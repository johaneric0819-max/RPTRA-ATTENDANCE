import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyPassword } from "@/lib/crypto";
import {
  createSession,
  setSessionCookie,
  checkInMemoryRateLimit,
  resetInMemoryRateLimit,
  getClientMeta,
} from "@/lib/auth";
import { logActivity } from "@/lib/audit";

const MAX_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export async function POST(request) {
  const meta = getClientMeta(request);

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const { username, password } = body;
  if (!username || !password) {
    return NextResponse.json({ error: "Username dan password wajib diisi." }, { status: 400 });
  }

  const usernameClean = String(username).trim().toLowerCase();
  const rateLimitKey = `login:${meta.ipAddress}:${usernameClean}`;

  // In-memory rate limiting
  const rateCheck = checkInMemoryRateLimit(rateLimitKey, MAX_ATTEMPTS, LOCKOUT_MINUTES * 60 * 1000);
  if (!rateCheck.allowed) {
    await logActivity({
      action: "LOGIN_RATE_LIMITED",
      category: "AUTH",
      severity: "WARNING",
      description: `Percobaan login berlebihan untuk username: ${usernameClean}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { username: usernameClean },
    });
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan login. Silakan tunggu ${rateCheck.retryAfterSec} detik.`,
        retryAfterSec: rateCheck.retryAfterSec,
      },
      { status: 429 }
    );
  }

  // Lookup user
  const user = await prisma.user.findFirst({
    where: {
      username: { equals: usernameClean, mode: "insensitive" },
      isActive: true,
    },
    include: { role: true },
  });

  if (!user) {
    await logActivity({
      action: "LOGIN_FAILED",
      category: "AUTH",
      severity: "WARNING",
      description: `Login gagal: username tidak ditemukan — ${usernameClean}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { username: usernameClean },
    });
    return NextResponse.json(
      { error: "Username atau password salah." },
      { status: 401 }
    );
  }

  // DB-level lockout
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const remaining = Math.ceil((user.lockedUntil - Date.now()) / 1000);
    return NextResponse.json(
      { error: `Akun dikunci karena terlalu banyak percobaan. Coba lagi dalam ${remaining} detik.`, retryAfterSec: remaining },
      { status: 429 }
    );
  }

  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
    const failCount = user.failedLoginAttempts + 1;
    const shouldLock = failCount >= MAX_ATTEMPTS;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: failCount,
        lockedUntil: shouldLock
          ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
          : null,
      },
    });
    await logActivity({
      userId: user.id,
      username: user.username,
      action: "LOGIN_FAILED",
      category: "AUTH",
      severity: "WARNING",
      description: `Login gagal: password salah (percobaan ke-${failCount})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { failCount, locked: shouldLock },
    });
    return NextResponse.json(
      { error: "Username atau password salah." },
      { status: 401 }
    );
  }

  // Success — reset counters
  await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    },
  });
  resetInMemoryRateLimit(rateLimitKey);

  const { jwt, session, expiresAt } = await createSession(user, meta, 12);

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "LOGIN_SUCCESS",
    category: "AUTH",
    severity: "INFO",
    description: `Login berhasil — ${user.username} (${user.role.code})`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { sessionId: session.id, role: user.role.code },
  });

  const response = NextResponse.json({
    success: true,
    user: {
      id: user.id,
      username: user.username,
      role: user.role.code,
      roleName: user.role.name,
    },
  });

  setSessionCookie(response, jwt, expiresAt);
  return response;
}
