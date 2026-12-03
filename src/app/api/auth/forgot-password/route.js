import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { generateSecureToken, sha256 } from "@/lib/crypto";
import { logActivity } from "@/lib/audit";
import { getClientMeta } from "@/lib/auth";
import { dispatchTelegramNotification } from "@/lib/telegram";

export async function POST(request) {
  const meta = getClientMeta(request);
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const identifier = String(body.identifier || "").trim().toLowerCase();
  if (!identifier) {
    return NextResponse.json({ error: "Username atau email wajib diisi." }, { status: 400 });
  }

  const user = await prisma.user.findFirst({
    where: {
      isActive: true,
      OR: [
        { username: { equals: identifier, mode: "insensitive" } },
        { email: { equals: identifier, mode: "insensitive" } },
      ],
    },
    include: { employee: true, rptra: true },
  });

  if (user) {
    const rawToken = generateSecureToken(24);
    const tokenHash = sha256(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: expiresAt,
      },
    });

    await logActivity({
      userId: user.id,
      username: user.username,
      action: "PASSWORD_RESET_REQUESTED",
      category: "AUTH",
      severity: "INFO",
      description: `Permintaan reset password untuk akun ${user.username}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const resetLink = `${baseUrl}/reset-password?token=${rawToken}`;

    // Notify admin Telegram group if configured so admin can forward or approve safely
    const adminChatId = user.rptra?.telegramChatId || process.env.TELEGRAM_CHAT_ID;
    if (adminChatId) {
      dispatchTelegramNotification({
        rptraId: user.rptraId || null,
        type: "ALERT",
        idempotencyKey: `pwdreset:${user.id}:${tokenHash.slice(0, 12)}`,
        chatId: adminChatId,
        messageText: `🔐 <b>Permintaan Reset Password</b>\n\nAkun: <code>${user.username}</code>\nNama: ${user.employee?.fullName || user.username}\nBerlaku hingga: 30 menit ke depan.\n\nJika pengguna meminta bantuan, berikan tautan reset atau reset langsung melalui panel Admin.`,
      }).catch(() => {});
    }

    // Only include direct token in non-production local development for convenience
    if (process.env.NODE_ENV !== "production") {
      return NextResponse.json({
        success: true,
        message: "Permintaan reset password berhasil diproses.",
        devResetUrl: resetLink,
      });
    }
  }

  return NextResponse.json({
    success: true,
    message:
      "Jika akun terdaftar dan aktif, instruksi reset password telah diproses. Hubungi Super Admin jika Anda memerlukan bantuan langsung.",
  });
}
