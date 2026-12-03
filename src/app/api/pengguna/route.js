import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { logActivity } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const roleCode = searchParams.get("role");
  const search = searchParams.get("search") || "";

  const users = await prisma.user.findMany({
    where: {
      ...(roleCode ? { role: { code: roleCode } } : {}),
      ...(search
        ? {
            OR: [
              { username: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { employee: { fullName: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      username: true,
      email: true,
      isActive: true,
      lastLoginAt: true,
      failedLoginAttempts: true,
      lockedUntil: true,
      createdAt: true,
      role: { select: { id: true, code: true, name: true } },
      rptra: { select: { id: true, name: true } },
      employee: { select: { id: true, fullName: true, nik: true, rptra: { select: { id: true, name: true } } } },
    },
  });

  const [roles, rptraList] = await Promise.all([
    prisma.role.findMany({ orderBy: { code: "asc" } }),
    prisma.rPTRA.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  return NextResponse.json({ users, roles, rptraList });
}

export async function POST(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const meta = getClientMeta(request);
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format tidak valid." }, { status: 400 });
  }

  const { username, email, password, roleCode, rptraId, fullName } = body;
  if (!username || !password || !roleCode) {
    return NextResponse.json({ error: "Username, password, dan role wajib diisi." }, { status: 400 });
  }
  if (String(password).length < 6) {
    return NextResponse.json({ error: "Password minimal 6 karakter." }, { status: 400 });
  }

  const cleanUsername = String(username).toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { username: cleanUsername } });
  if (existing) {
    return NextResponse.json({ error: "Username sudah terdaftar." }, { status: 409 });
  }

  const role = await prisma.role.findUnique({ where: { code: roleCode } });
  if (!role) {
    return NextResponse.json({ error: "Role tidak ditemukan." }, { status: 404 });
  }

  const passwordHash = await hashPassword(password);
  const created = await prisma.user.create({
    data: {
      username: cleanUsername,
      email: email || null,
      passwordHash,
      roleId: role.id,
      rptraId: rptraId || null,
      isActive: true,
    },
    include: { role: true, rptra: true },
  });

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "USER_CREATED",
    category: "SYSTEM",
    severity: "INFO",
    description: `Akun pengguna baru: ${cleanUsername} (${roleCode})${fullName ? ` - ${fullName}` : ""}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ success: true, user: created }, { status: 201 });
}
