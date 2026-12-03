import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { logActivity } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"]);
  if (error) return error;
  const { id } = await params;
  const employee = await prisma.employee.findUnique({
    where: { id },
    include: { rptra: true, user: { select: { id: true, username: true, lastLoginAt: true, isActive: true, createdAt: true } } },
  });
  if (!employee) return NextResponse.json({ error: "Pegawai tidak ditemukan." }, { status: 404 });
  if (user.role === "ADMIN_RPTRA" && employee.rptraId !== user.rptraId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  return NextResponse.json(employee);
}

export async function PUT(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;
  const meta = getClientMeta(request);
  const { id } = await params;
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Format tidak valid." }, { status: 400 }); }

  const employee = await prisma.employee.findUnique({ where: { id } });
  if (!employee) return NextResponse.json({ error: "Pegawai tidak ditemukan." }, { status: 404 });
  if (user.role === "ADMIN_RPTRA" && employee.rptraId !== user.rptraId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { fullName, employeeCode, phone, email, address, gender, position, status, rptraId, newPassword, photoUrl } = body;

  const updateData = {};
  if (fullName) updateData.fullName = String(fullName).trim();
  if (employeeCode !== undefined) {
    const normalizedEmployeeCode = employeeCode ? String(employeeCode).trim() : null;
    if (normalizedEmployeeCode) {
      const existingEmployeeCode = await prisma.employee.findUnique({
        where: { employeeCode: normalizedEmployeeCode },
        select: { id: true },
      });
      if (existingEmployeeCode && existingEmployeeCode.id !== id) {
        return NextResponse.json({ error: "ID Pegawai sudah terdaftar." }, { status: 409 });
      }
    }
    updateData.employeeCode = normalizedEmployeeCode;
  }
  if (phone !== undefined) updateData.phone = phone || null;
  if (email !== undefined) updateData.email = email || null;
  if (address !== undefined) updateData.address = address || null;
  if (gender !== undefined) updateData.gender = gender || null;
  if (position) updateData.position = position;
  if (status) updateData.status = status;
  if (photoUrl !== undefined) updateData.photoUrl = photoUrl || null;
  if (rptraId && user.role === "SUPER_ADMIN") updateData.rptraId = rptraId;

  const userUpdateData = {};
  if (newPassword) {
    if (String(newPassword).length < 6) return NextResponse.json({ error: "Password minimal 6 karakter." }, { status: 400 });
    userUpdateData.passwordHash = await hashPassword(newPassword);
    userUpdateData.sessionVersion = { increment: 1 };
  }
  if (status === "NONAKTIF") {
    userUpdateData.isActive = false;
  } else if (status === "AKTIF") {
    userUpdateData.isActive = true;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const emp = await tx.employee.update({ where: { id }, data: updateData });
    if (Object.keys(userUpdateData).length > 0) {
      await tx.user.update({ where: { id: employee.userId }, data: userUpdateData });
    }
    return emp;
  });

  await logActivity({
    userId: user.id, username: user.username, action: "PEGAWAI_UPDATED",
    category: "DATA_PEGAWAI", severity: "INFO",
    description: `Data pegawai diperbarui: ${employee.fullName}`,
    ipAddress: meta.ipAddress, metadata: { employeeId: id, changed: Object.keys(updateData) },
  });

  return NextResponse.json({ success: true, employee: updated });
}

export async function DELETE(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;
  const meta = getClientMeta(request);
  const { id } = await params;

  const employee = await prisma.employee.findUnique({ where: { id } });
  if (!employee) return NextResponse.json({ error: "Pegawai tidak ditemukan." }, { status: 404 });

  // Soft delete — nonaktifkan
  await prisma.$transaction([
    prisma.employee.update({ where: { id }, data: { status: "NONAKTIF" } }),
    prisma.user.update({ where: { id: employee.userId }, data: { isActive: false, sessionVersion: { increment: 1 } } }),
  ]);

  await logActivity({
    userId: user.id, username: user.username, action: "PEGAWAI_DELETED",
    category: "DATA_PEGAWAI", severity: "WARNING",
    description: `Pegawai dinonaktifkan: ${employee.fullName} (NIK: ${employee.nik})`,
    ipAddress: meta.ipAddress, metadata: { employeeId: id },
  });

  return NextResponse.json({ success: true });
}
