import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { logActivity } from "@/lib/audit";
import { wibDateTimeToUtc } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const where =
    user.role !== "SUPER_ADMIN" && user.rptraId
      ? { attendance: { rptraId: user.rptraId } }
      : {};

  const corrections = await prisma.attendanceCorrection.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      employee: { select: { fullName: true, nik: true } },
      attendance: { select: { attendanceDate: true, rptra: { select: { name: true } } } },
      requestedBy: { select: { username: true } },
      approvedBy: { select: { username: true } },
    },
  });

  return NextResponse.json({ corrections });
}

export async function POST(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const meta = getClientMeta(request);
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format tidak valid." }, { status: 400 });
  }

  const {
    attendanceId,
    employeeId,
    attendanceDate,
    newStatus,
    newCheckInTime,
    newCheckOutTime,
    reason,
    autoApprove = true,
  } = body;

  if (!newStatus || !reason || String(reason).trim().length < 5) {
    return NextResponse.json(
      { error: "Status baru dan alasan koreksi (minimal 5 karakter) wajib diisi." },
      { status: 400 }
    );
  }

  let attendance = null;
  if (attendanceId) {
    attendance = await prisma.attendance.findUnique({
      where: { id: attendanceId },
      include: { employee: true },
    });
  } else if (employeeId && attendanceDate) {
    const emp = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!emp) {
      return NextResponse.json({ error: "Pegawai tidak ditemukan." }, { status: 404 });
    }
    attendance = await prisma.attendance.findUnique({
      where: { employeeId_attendanceDate: { employeeId, attendanceDate } },
      include: { employee: true },
    });
    if (!attendance) {
      attendance = await prisma.attendance.create({
        data: {
          employeeId: emp.id,
          rptraId: emp.rptraId,
          attendanceDate,
          status: "TIDAK_HADIR",
        },
        include: { employee: true },
      });
    }
  }

  if (!attendance) {
    return NextResponse.json({ error: "Data absensi tidak ditemukan." }, { status: 404 });
  }

  if (user.role === "ADMIN_RPTRA" && attendance.rptraId !== user.rptraId) {
    return NextResponse.json(
      { error: "Anda hanya dapat mengoreksi absensi pegawai di RPTRA Anda." },
      { status: 403 }
    );
  }

  const dateStr = attendance.attendanceDate;
  const parsedCheckIn = newCheckInTime ? wibDateTimeToUtc(dateStr, newCheckInTime) : attendance.checkInAt;
  const parsedCheckOut = newCheckOutTime ? wibDateTimeToUtc(dateStr, newCheckOutTime) : attendance.checkOutAt;

  // Super Admin can always approve immediately; Admin RPTRA can approve immediately if autoApprove=true (or submit PENDING for review)
  const shouldApprove = user.role === "SUPER_ADMIN" || autoApprove !== false;

  const result = await prisma.$transaction(async (tx) => {
    const correction = await tx.attendanceCorrection.create({
      data: {
        attendanceId: attendance.id,
        employeeId: attendance.employeeId,
        requestedById: user.id,
        approvedById: shouldApprove ? user.id : null,
        previousStatus: attendance.status,
        newStatus,
        previousCheckInAt: attendance.checkInAt,
        newCheckInAt: parsedCheckIn,
        previousCheckOutAt: attendance.checkOutAt,
        newCheckOutAt: parsedCheckOut,
        reason: String(reason).trim(),
        approvalStatus: shouldApprove ? "APPROVED" : "PENDING",
        approvalNote: shouldApprove ? "Disetujui langsung oleh admin berwenang" : null,
        approvedAt: shouldApprove ? new Date() : null,
      },
    });

    if (shouldApprove) {
      await tx.attendance.update({
        where: { id: attendance.id },
        data: {
          status: newStatus,
          checkInAt: parsedCheckIn,
          checkOutAt: parsedCheckOut,
          checkInLocationStatus: parsedCheckIn ? "CORRECTED" : attendance.checkInLocationStatus,
          checkOutLocationStatus: parsedCheckOut ? "CORRECTED" : attendance.checkOutLocationStatus,
          isCorrected: true,
          notes: `Koreksi: ${String(reason).trim()}`,
        },
      });
    }

    return correction;
  });

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "ATTENDANCE_CORRECTED",
    category: "CORRECTION",
    severity: "WARNING",
    description: `Koreksi absensi ${attendance.employee.fullName} (${dateStr}): ${attendance.status} -> ${newStatus}. Alasan: ${reason}`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { correctionId: result.id, attendanceId: attendance.id, approved: shouldApprove },
  });

  return NextResponse.json({ success: true, correction: result });
}

export async function PUT(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const meta = getClientMeta(request);
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format tidak valid." }, { status: 400 });
  }

  const { correctionId, approvalStatus, approvalNote } = body;
  if (!correctionId || !["APPROVED", "REJECTED"].includes(approvalStatus)) {
    return NextResponse.json({ error: "Data persetujuan tidak valid." }, { status: 400 });
  }

  const correction = await prisma.attendanceCorrection.findUnique({
    where: { id: correctionId },
    include: { attendance: true, employee: true },
  });
  if (!correction) {
    return NextResponse.json({ error: "Pengajuan koreksi tidak ditemukan." }, { status: 404 });
  }
  if (user.role === "ADMIN_RPTRA" && correction.attendance.rptraId !== user.rptraId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.attendanceCorrection.update({
      where: { id: correctionId },
      data: {
        approvalStatus,
        approvalNote: approvalNote || null,
        approvedById: user.id,
        approvedAt: new Date(),
      },
    });
    if (approvalStatus === "APPROVED") {
      await tx.attendance.update({
        where: { id: correction.attendanceId },
        data: {
          status: correction.newStatus,
          checkInAt: correction.newCheckInAt,
          checkOutAt: correction.newCheckOutAt,
          isCorrected: true,
          notes: `Koreksi disetujui: ${correction.reason}`,
        },
      });
    }
  });

  await logActivity({
    userId: user.id,
    username: user.username,
    action: `CORRECTION_${approvalStatus}`,
    category: "CORRECTION",
    severity: "INFO",
    description: `Koreksi absensi ${correction.employee.fullName} ${approvalStatus === "APPROVED" ? "disetujui" : "ditolak"}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ success: true });
}
