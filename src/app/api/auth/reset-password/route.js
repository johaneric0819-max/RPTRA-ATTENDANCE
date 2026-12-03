import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { hashPassword, sha256 } from "@/lib/crypto";
import { logActivity } from "@/lib/audit";
import { getClientMeta } from "@/lib/auth";

export async function POST(request) {
  const meta = getClientMeta(request);
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const { token, newPassword } = body;
  if (!token || !newPassword) {
    return NextResponse.json({ error: "Token dan password baru wajib diisi." }, { status: 400 });
  }
  if (String(newPassword).length < 6) {
    return NextResponse.json({ error: "Password baru minimal 6 karakter." }, { status: 400 });
  }

  const tokenHash = sha256(token);
  const user = await prisma.user.findFirst({
    where: {
      resetTokenHash: tokenHash,
      resetTokenExpiresAt: { gt: new Date() },
      isActive: true,
    },
  });

  if (!user) {
    return NextResponse.json(
      { error: "Token reset password tidak valid atau sudah kedaluwarsa." },
      { status: 400 }
    );
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
        sessionVersion: { increment: 1 },
      },
    }),
    prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "PASSWORD_RESET_COMPLETED",
    category: "AUTH",
    severity: "INFO",
    description: `Password berhasil direset untuk akun ${user.username}`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return NextResponse.json({
    success: true,
    message: "Password berhasil diperbarui. Silakan login dengan password baru Anda.",
  });
}
