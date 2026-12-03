import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { logActivity } from "@/lib/audit";
import ExcelJS from "exceljs";

export const dynamic = "force-dynamic";

export async function GET() {
  const { error } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Template Import Pegawai");

  sheet.addRow([
    "Nama Lengkap",
    "NIK",
    "Kode RPTRA",
    "Username",
    "Password",
    "Jenis Kelamin (L/P)",
    "Jabatan",
    "No HP",
    "Email",
    "Alamat",
    "ID Pegawai",
  ]);
  sheet.getRow(1).font = { bold: true };
  sheet.addRow([
    "Budi Santoso",
    "3171012345670001",
    "RPTRA-KLT",
    "budi.pjlp",
    "Pjlp2026!",
    "L",
    "Pengelola RPTRA",
    "081234567890",
    "budi@rptra.jakarta.go.id",
    "Jl. Merdeka No. 10 Jakarta",
    "12345678",
  ]);
  sheet.columns = [
    { width: 24 }, { width: 20 }, { width: 14 }, { width: 18 }, { width: 16 },
    { width: 18 }, { width: 20 }, { width: 16 }, { width: 26 }, { width: 30 },
    { width: 18 },
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-import-pegawai-pjlp.xlsx"',
    },
  });
}

export async function POST(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const meta = getClientMeta(request);
  const formData = await request.formData();
  const file = formData.get("file");

  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "File Excel (.xlsx) wajib diunggah." }, { status: 400 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const sheet = workbook.worksheets[0];
  if (!sheet) {
    return NextResponse.json({ error: "Worksheet Excel tidak ditemukan." }, { status: 400 });
  }

  const pegawaiRole = await prisma.role.findUnique({ where: { code: "PEGAWAI_PJLP" } });
  if (!pegawaiRole) {
    return NextResponse.json({ error: "Role PEGAWAI_PJLP belum tersedia." }, { status: 500 });
  }

  const rptraList = await prisma.rPTRA.findMany({ where: { isActive: true } });
  const rptraByCode = Object.fromEntries(rptraList.map((r) => [r.code.toUpperCase(), r]));

  let imported = 0;
  let skipped = 0;
  const errors = [];

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);
    const fullName = String(row.getCell(1).value || "").trim();
    const nik = String(row.getCell(2).value || "").trim();
    const rptraCode = String(row.getCell(3).value || "").toUpperCase().trim();
    const username = String(row.getCell(4).value || "").toLowerCase().trim();
    const password = String(row.getCell(5).value || "Pjlp2026!").trim();
    const genderRaw = String(row.getCell(6).value || "").toUpperCase().trim();
    const position = String(row.getCell(7).value || "Pengelola RPTRA").trim();
    const phone = String(row.getCell(8).value || "").trim() || null;
    const email = String(row.getCell(9).value || "").trim() || null;
    const address = String(row.getCell(10).value || "").trim() || null;
    const employeeCode = String(row.getCell(11).value || "").trim() || null;

    if (!fullName && !nik && !username) continue;
    if (!fullName || !nik || !username || !rptraCode) {
      skipped++;
      errors.push(`Baris ${rowNumber}: Nama, NIK, Kode RPTRA, atau Username kosong.`);
      continue;
    }

    const rptra = rptraByCode[rptraCode];
    if (!rptra) {
      skipped++;
      errors.push(`Baris ${rowNumber}: Kode RPTRA "${rptraCode}" tidak ditemukan.`);
      continue;
    }
    if (user.role === "ADMIN_RPTRA" && rptra.id !== user.rptraId) {
      skipped++;
      errors.push(`Baris ${rowNumber}: Anda tidak berhak mengimpor pegawai ke RPTRA ${rptraCode}.`);
      continue;
    }

    const duplicateConditions = [{ nik }, { user: { username } }];
    if (employeeCode) duplicateConditions.push({ employeeCode });
    const dup = await prisma.employee.findFirst({
      where: { OR: duplicateConditions },
    });
    if (dup) {
      skipped++;
      errors.push(`Baris ${rowNumber}: NIK (${nik}), Username (${username}), atau ID Pegawai sudah terdaftar.`);
      continue;
    }

    const passwordHash = await hashPassword(password);
    const gender = genderRaw.startsWith("P")
      ? "PEREMPUAN"
      : genderRaw.startsWith("L")
        ? "LAKI_LAKI"
        : null;

    await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          username,
          email,
          passwordHash,
          roleId: pegawaiRole.id,
          rptraId: rptra.id,
          isActive: true,
        },
      });
      await tx.employee.create({
        data: {
          userId: createdUser.id,
          rptraId: rptra.id,
          fullName,
          employeeCode,
          nik,
          phone,
          email,
          address,
          gender,
          position,
          status: "AKTIF",
        },
      });
    });
    imported++;
  }

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "PEGAWAI_IMPORTED",
    category: "EMPLOYEE",
    severity: "INFO",
    description: `Import Excel pegawai: ${imported} berhasil, ${skipped} dilewati`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ success: true, imported, skipped, errors });
}
