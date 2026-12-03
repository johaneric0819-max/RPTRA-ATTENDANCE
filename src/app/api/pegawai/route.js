import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { logActivity } from "@/lib/audit";
import { getClientMeta } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(100, parseInt(searchParams.get("limit") || "20", 10));
  const skip = (page - 1) * limit;
  const search = searchParams.get("search") || "";
  const rptraId = searchParams.get("rptraId");
  const statusParam = searchParams.get("status");

  const effectiveRptraId =
    user.role !== "SUPER_ADMIN" ? user.rptraId : (rptraId || undefined);

  const where = {
    status: statusParam || "AKTIF",
    ...(effectiveRptraId ? { rptraId: effectiveRptraId } : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: "insensitive" } },
            { nik: { contains: search } },
            { phone: { contains: search } },
          ],
        }
      : {}),
  };

  const [employees, total] = await Promise.all([
    prisma.employee.findMany({
      where,
      skip,
      take: limit,
      orderBy: { fullName: "asc" },
      include: {
        rptra: { select: { id: true, name: true } },
        user: { select: { id: true, username: true, lastLoginAt: true, isActive: true } },
      },
    }),
    prisma.employee.count({ where }),
  ]);

  return NextResponse.json({
    employees,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

export async function POST(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const meta = getClientMeta(request);
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Format tidak valid." }, { status: 400 }); }

  const { fullName, employeeCode, nik, phone, email, address, gender, position, rptraId, username, password, status } = body;
  if (!fullName || !nik || !username || !password || !rptraId) {
    return NextResponse.json({ error: "Data wajib tidak lengkap (Nama, NIK, RPTRA, Username, Password)." }, { status: 400 });
  }

  if (user.role === "ADMIN_RPTRA" && rptraId !== user.rptraId) {
    return NextResponse.json({ error: "Anda hanya dapat menambah pegawai di RPTRA Anda." }, { status: 403 });
  }

  // Check uniqueness
  const normalizedEmployeeCode = employeeCode ? String(employeeCode).trim() : null;
  const [existingNik, existingUsername, existingEmployeeCode] = await Promise.all([
    prisma.employee.findUnique({ where: { nik: String(nik) } }),
    prisma.user.findUnique({ where: { username: String(username).toLowerCase() } }),
    normalizedEmployeeCode
      ? prisma.employee.findUnique({ where: { employeeCode: normalizedEmployeeCode } })
      : null,
  ]);
  if (existingNik) return NextResponse.json({ error: "NIK sudah terdaftar." }, { status: 409 });
  if (existingUsername) return NextResponse.json({ error: "Username sudah digunakan." }, { status: 409 });
  if (existingEmployeeCode) return NextResponse.json({ error: "ID Pegawai sudah terdaftar." }, { status: 409 });

  const pegawaiRole = await prisma.role.findUnique({ where: { code: "PEGAWAI_PJLP" } });
  if (!pegawaiRole) return NextResponse.json({ error: "Konfigurasi role tidak ditemukan." }, { status: 500 });

  const passwordHash = await hashPassword(password);
  const result = await prisma.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        username: String(username).toLowerCase().trim(),
        passwordHash,
        roleId: pegawaiRole.id,
        rptraId,
        isActive: true,
      },
    });
    const newEmployee = await tx.employee.create({
      data: {
        userId: newUser.id,
        rptraId,
        fullName: String(fullName).trim(),
        employeeCode: normalizedEmployeeCode,
        nik: String(nik).trim(),
        phone: phone || null,
        email: email || null,
        address: address || null,
        gender: gender || null,
        position: position || "Pengelola RPTRA",
        status: status || "AKTIF",
      },
    });
    return newEmployee;
  });

  await logActivity({
    userId: user.id, username: user.username, action: "PEGAWAI_CREATED",
    category: "DATA_PEGAWAI", severity: "INFO",
    description: `Pegawai baru dibuat: ${fullName} (NIK: ${nik})`,
    ipAddress: meta.ipAddress,
    metadata: { employeeId: result.id, rptraId },
  });

  return NextResponse.json({ success: true, employee: result }, { status: 201 });
}
