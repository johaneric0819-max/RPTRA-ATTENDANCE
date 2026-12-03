import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const rptraList = await prisma.rPTRA.findMany({
    where: user.role !== "SUPER_ADMIN" ? { id: user.rptraId } : {},
    include: {
      locations: { where: { isActive: true }, orderBy: { isPrimary: "desc" } },
      _count: { select: { employees: { where: { status: "AKTIF" } }, qrTokens: true } },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ rptraList });
}

export async function POST(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;
  const meta = getClientMeta(request);

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Format tidak valid." }, { status: 400 }); }

  const { code, name, address, kelurahan, kecamatan, latitude, longitude, radiusMeters, telegramChatId } = body;
  if (!code || !name || !address) return NextResponse.json({ error: "Kode, nama, dan alamat RPTRA wajib diisi." }, { status: 400 });
  if (latitude === undefined || longitude === undefined) return NextResponse.json({ error: "Koordinat GPS wajib diisi." }, { status: 400 });

  const existing = await prisma.rPTRA.findUnique({ where: { code } });
  if (existing) return NextResponse.json({ error: "Kode RPTRA sudah digunakan." }, { status: 409 });

  const rptra = await prisma.$transaction(async (tx) => {
    const r = await tx.rPTRA.create({
      data: {
        code: String(code).toUpperCase().trim(),
        name: String(name).trim(),
        address: String(address).trim(),
        kelurahan: kelurahan || null,
        kecamatan: kecamatan || null,
        telegramChatId: telegramChatId || null,
        isActive: true,
      },
    });
    await tx.rPTRALocation.create({
      data: {
        rptraId: r.id,
        label: "Titik Utama RPTRA",
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        radiusMeters: parseInt(radiusMeters) || 50,
        isPrimary: true,
        isActive: true,
      },
    });
    return r;
  });

  await logActivity({
    userId: user.id, username: user.username, action: "RPTRA_CREATED",
    category: "RPTRA", severity: "INFO",
    description: `RPTRA baru: ${name} (${code})`,
    ipAddress: meta.ipAddress, metadata: { rptraId: rptra.id },
  });

  return NextResponse.json({ success: true, rptra }, { status: 201 });
}
