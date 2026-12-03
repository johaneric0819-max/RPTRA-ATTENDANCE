import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import prisma from "./prisma";
import { generateSecureToken, sha256 } from "./crypto";
import {
  SESSION_COOKIE_NAME,
  signSessionJwt,
  verifySessionJwt,
} from "./jwt";

export { SESSION_COOKIE_NAME, signSessionJwt, verifySessionJwt };

const globalRateStore = globalThis.__pjlpLoginRateLimit || new Map();
if (!globalThis.__pjlpLoginRateLimit) {
  globalThis.__pjlpLoginRateLimit = globalRateStore;
}

export function getClientMeta(request) {
  if (!request) return { ipAddress: "unknown", userAgent: "unknown" };
  const forwarded = request.headers.get("x-forwarded-for");
  const ipAddress =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "127.0.0.1";
  const userAgent = request.headers.get("user-agent") || "unknown";
  return { ipAddress, userAgent };
}

/**
 * In-memory rate limiting helper (5 attempts per 15 minutes per IP+username key)
 */
export function checkInMemoryRateLimit(key, maxAttempts = 8, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const entry = globalRateStore.get(key);
  if (!entry || now > entry.resetAt) {
    globalRateStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxAttempts - 1 };
  }
  if (entry.count >= maxAttempts) {
    const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
    return { allowed: false, retryAfterSec };
  }
  entry.count += 1;
  return { allowed: true, remaining: maxAttempts - entry.count };
}

export function resetInMemoryRateLimit(key) {
  globalRateStore.delete(key);
}

export async function createSession(user, meta = {}, expiresInHours = 12) {
  const rawToken = generateSecureToken(32);
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash,
      ipAddress: meta.ipAddress || null,
      userAgent: meta.userAgent || null,
      expiresAt,
    },
  });

  const jwt = await signSessionJwt(
    {
      sid: session.id,
      uid: user.id,
      role: user.role.code,
      sv: user.sessionVersion,
      th: tokenHash,
    },
    expiresInHours
  );

  return { jwt, session, expiresAt };
}

export async function setSessionCookie(response, jwt, expiresAt) {
  response.cookies.set(SESSION_COOKIE_NAME, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(response) {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function revokeCurrentSession() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const payload = await verifySessionJwt(token);
    if (payload?.sid) {
      await prisma.session.updateMany({
        where: { id: payload.sid, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  } catch {
    // ignore
  }
}

/**
 * Validates JWT AND active DB Session + active User + sessionVersion.
 * Returns normalized user context or null.
 */
export async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const payload = await verifySessionJwt(token);
    if (!payload?.sid || !payload?.uid) return null;

    const session = await prisma.session.findUnique({
      where: { id: payload.sid },
      include: {
        user: {
          include: {
            role: true,
            rptra: true,
            employee: {
              include: {
                rptra: true,
              },
            },
          },
        },
      },
    });

    if (!session) return null;
    if (session.revokedAt) return null;
    if (session.expiresAt <= new Date()) return null;
    if (session.tokenHash !== payload.th) return null;
    if (!session.user || !session.user.isActive) return null;
    if (session.user.sessionVersion !== payload.sv) return null;
    if (
      session.user.employee &&
      session.user.employee.status !== "AKTIF" &&
      session.user.role.code === "PEGAWAI_PJLP"
    ) {
      return null;
    }

    const u = session.user;
    return {
      sessionId: session.id,
      id: u.id,
      username: u.username,
      email: u.email,
      role: u.role.code,
      roleName: u.role.name,
      rptraId: u.rptraId || u.employee?.rptraId || null,
      rptraName: u.rptra?.name || u.employee?.rptra?.name || null,
      employeeId: u.employee?.id || null,
      fullName: u.employee?.fullName || u.username,
      nik: u.employee?.nik || null,
      position: u.employee?.position || u.role.name,
      photoUrl: u.employee?.photoUrl || null,
    };
  } catch {
    return null;
  }
}

/**
 * Enforces authentication & optional role check in API routes.
 */
export async function requireApiAuth(allowedRoles = null) {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Sesi tidak valid atau telah berakhir. Silakan login kembali." },
        { status: 401 }
      ),
      user: null,
    };
  }

  if (Array.isArray(allowedRoles) && !allowedRoles.includes(user.role)) {
    return {
      error: NextResponse.json(
        { error: "Anda tidak memiliki izin akses untuk fitur ini." },
        { status: 403 }
      ),
      user: null,
    };
  }

  return { error: null, user };
}

/**
 * Scope helper: returns effective rptraId filter for scoped roles.
 */
export function getScopedRptraId(user, requestedRptraId = null) {
  if (user.role === "SUPER_ADMIN") {
    return requestedRptraId || null;
  }
  return user.rptraId || "__NONE__";
}

export async function requirePageRole(allowedRoles) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (Array.isArray(allowedRoles) && !allowedRoles.includes(user.role)) {
    redirect("/dashboard");
  }
  return user;
}
