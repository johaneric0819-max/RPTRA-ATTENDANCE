import { NextResponse } from "next/server";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { getWibDateString } from "@/lib/timezone";
import { logActivity } from "@/lib/audit";

export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_WORKDAYS = 365;
const FILE_TYPES = {
  "application/pdf": { extension: "pdf", signature: Buffer.from("%PDF-") },
  "image/jpeg": { extension: "jpg", signature: Buffer.from([0xff, 0xd8, 0xff]) },
  "image/png": {
    extension: "png",
    signature: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
};

function getPrivateProofDirectory() {
  return path.join(process.cwd(), "private", "leave-proofs");
}

function addDays(date, days) {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function isValidDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function getWorkDates(startDate, requestedDays, holidays) {
  const dates = [];
  const scanLimit = requestedDays * 3 + 30;
  for (let offset = 0; offset < scanLimit && dates.length < requestedDays; offset += 1) {
    const date = addDays(startDate, offset);
    const day = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    if (day !== 0 && day !== 6 && !holidays.has(date)) dates.push(date);
  }
  return dates;
}

export async function GET() {
  const { error, user } = await requireApiAuth(["PEGAWAI_PJLP"]);
  if (error) return error;
  if (!user.employeeId) {
    return NextResponse.json({ error: "Profil pegawai tidak ditemukan." }, { status: 404 });
  }

  const records = await prisma.attendance.findMany({
    where: { employeeId: user.employeeId, status: "CUTI" },
    orderBy: { attendanceDate: "desc" },
    take: 120,
    select: {
      id: true,
      attendanceDate: true,
      leaveProofName: true,
    },
  });

  return NextResponse.json({ records });
}

export async function POST(request) {
  const { error, user } = await requireApiAuth(["PEGAWAI_PJLP"]);
  if (error) return error;
  if (!user.employeeId) {
    return NextResponse.json({ error: "Profil pegawai tidak ditemukan." }, { status: 404 });
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Data pengajuan cuti tidak valid." }, { status: 400 });
  }

  const startDate = String(formData.get("startDate") || "");
  const workdaysValue = String(formData.get("workdays") || "");
  const requestedWorkdays = Number(workdaysValue);
  const file = formData.get("proof");

  if (!isValidDate(startDate) || startDate < getWibDateString()) {
    return NextResponse.json(
      { error: "Tanggal mulai cuti harus hari ini atau tanggal mendatang." },
      { status: 400 }
    );
  }
  if (!/^\d+$/.test(workdaysValue) || requestedWorkdays < 1 || requestedWorkdays > MAX_WORKDAYS) {
    return NextResponse.json(
      { error: `Jumlah hari kerja cuti harus antara 1 dan ${MAX_WORKDAYS} hari.` },
      { status: 400 }
    );
  }
  if (!file || typeof file === "string" || file.size === 0) {
    return NextResponse.json({ error: "Unggah surat cuti sebagai bukti." }, { status: 400 });
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Ukuran surat cuti maksimal 5 MB." }, { status: 400 });
  }

  const fileType = FILE_TYPES[file.type];
  if (!fileType) {
    return NextResponse.json(
      { error: "Format surat cuti harus PDF, JPG, atau PNG." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!buffer.subarray(0, fileType.signature.length).equals(fileType.signature)) {
    return NextResponse.json({ error: "Isi file tidak sesuai dengan format yang dipilih." }, { status: 400 });
  }

  const employee = await prisma.employee.findUnique({
    where: { id: user.employeeId },
    select: { id: true, fullName: true, rptraId: true, status: true },
  });
  if (!employee || employee.status !== "AKTIF") {
    return NextResponse.json({ error: "Data pegawai tidak aktif atau tidak ditemukan." }, { status: 403 });
  }

  const holidayEndDate = addDays(startDate, requestedWorkdays * 3 + 29);
  const configuredHolidays = await prisma.holiday.findMany({
    where: {
      date: { gte: startDate, lte: holidayEndDate },
      OR: [{ rptraId: employee.rptraId }, { rptraId: null }],
    },
    select: { date: true },
  });
  const holidays = new Set(configuredHolidays.map((holiday) => holiday.date));
  const workDates = getWorkDates(startDate, requestedWorkdays, holidays);
  if (workDates.length !== requestedWorkdays) {
    return NextResponse.json(
      { error: "Rentang tanggal tidak cukup untuk menghitung durasi cuti. Kurangi jumlah hari atau pilih tanggal mulai lain." },
      { status: 422 }
    );
  }

  const existingRecords = await prisma.attendance.findMany({
    where: { employeeId: employee.id, attendanceDate: { in: workDates } },
    select: { attendanceDate: true },
  });
  if (existingRecords.length > 0) {
    const conflictingDates = existingRecords.map((record) => record.attendanceDate);
    return NextResponse.json(
      {
        error: `Sudah ada catatan absensi pada tanggal ${conflictingDates.join(", ")}. Pengajuan cuti tidak mengubah absensi yang sudah ada.`,
      },
      { status: 409 }
    );
  }

  const filename = `${randomUUID()}.${fileType.extension}`;
  const proofPath = path.join(getPrivateProofDirectory(), filename);
  await mkdir(getPrivateProofDirectory(), { recursive: true });
  await writeFile(proofPath, buffer, { flag: "wx" });

  let attendances;
  try {
    attendances = await prisma.$transaction(async (tx) => {
      await tx.attendance.createMany({
        data: workDates.map((date) => ({
          employeeId: employee.id,
          rptraId: employee.rptraId,
          attendanceDate: date,
          status: "CUTI",
          leaveProofPath: filename,
          leaveProofMimeType: file.type,
          leaveProofName: path.basename(file.name).slice(0, 180) || `surat-cuti.${fileType.extension}`,
        })),
      });
      return tx.attendance.findMany({
        where: { employeeId: employee.id, attendanceDate: { in: workDates } },
        select: { id: true, status: true, attendanceDate: true },
        orderBy: { attendanceDate: "asc" },
      });
    });
  } catch (err) {
    await unlink(proofPath).catch(() => {});
    console.error("[Leave Proof Upload Error]", err?.message || err);
    return NextResponse.json({ error: "Pengajuan cuti gagal disimpan. Silakan coba kembali." }, { status: 500 });
  }

  const meta = getClientMeta(request);
  await logActivity({
    userId: user.id,
    username: user.username,
    action: "ABSENSI_CUTI_DIAJUKAN",
    category: "ABSENSI",
    severity: "INFO",
    description: `Cuti ${employee.fullName} dicatat selama ${workDates.length} hari kerja (${workDates[0]} s.d. ${workDates[workDates.length - 1]}).`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: {
      attendanceIds: attendances.map((attendance) => attendance.id),
      employeeId: employee.id,
      startDate: workDates[0],
      endDate: workDates[workDates.length - 1],
      workdays: workDates.length,
      dates: workDates,
    },
  });

  return NextResponse.json({
    success: true,
    message: `Cuti selama ${workDates.length} hari kerja berhasil dicatat.`,
    attendance: {
      count: attendances.length,
      startDate: workDates[0],
      endDate: workDates[workDates.length - 1],
      dates: workDates,
    },
  });
}
