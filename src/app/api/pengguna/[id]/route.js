import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { logActivity } from "@/lib/audit";

export async function PUT(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const meta = getClientMeta(request);
  const { id } = await params;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format tidak valid." }, { status: 400 });
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ error: "Pengguna tidak ditemukan." }, { status: 404 });
  }

  const { roleCode, rptraId, isActive, newPassword, unlockAccount, revokeSessions } = body;
  const updateData = {};

  if (roleCode) {
    const role = await prisma.role.findUnique({ where: { code: roleCode } });
    if (role) updateData.roleId = role.id;
  }
  if (rptraId !== undefined) updateData.rptraId = rptraId || null;
  if (isActive !== undefined) {
    updateData.isActive = Boolean(isActive);
    if (!isActive) updateData.sessionVersion = { increment: 1 };
  }
  if (newPassword) {
    if (String(newPassword).length < 6) {
      return NextResponse.json({ error: "Password baru minimal 6 karakter." }, { status: 400 });
    }
    updateData.passwordHash = await hashPassword(newPassword);
    updateData.sessionVersion = { increment: 1 };
  }
  if (unlockAccount) {
    updateData.failedLoginAttempts = 0;
    updateData.lockedUntil = null;
  }
  if (revokeSessions) {
    updateData.sessionVersion = { increment: 1 };
  }

  const updated = await prisma.user.update({
    where: { id },
    data: updateData,
    include: { role: true, rptra: true },
  });

  if (revokeSessions || newPassword || isActive === false) {
    await prisma.session.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "USER_UPDATED",
    category: "SYSTEM",
    severity: "WARNING",
    description: `Akun pengguna ${target.username} diperbarui`,
    ipAddress: meta.ipAddress,
    metadata: { targetUserId: id, fields: Object.keys(updateData) },
  });

  return NextResponse.json({ success: true, user: updated });
}
