import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function PUT(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const meta = getClientMeta(request);
  const { id } = await params;
  if (user.role === "ADMIN_RPTRA" && id !== user.rptraId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format tidak valid." }, { status: 400 });
  }

  const existing = await prisma.rPTRA.findUnique({
    where: { id },
    include: { locations: { where: { isPrimary: true }, take: 1 } },
  });
  if (!existing) {
    return NextResponse.json({ error: "RPTRA tidak ditemukan." }, { status: 404 });
  }

  const {
    name,
    address,
    kelurahan,
    kecamatan,
    telegramChatId,
    isActive,
    latitude,
    longitude,
    radiusMeters,
  } = body;

  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.rPTRA.update({
      where: { id },
      data: {
        ...(name ? { name: String(name).trim() } : {}),
        ...(address ? { address: String(address).trim() } : {}),
        ...(kelurahan !== undefined ? { kelurahan: kelurahan || null } : {}),
        ...(kecamatan !== undefined ? { kecamatan: kecamatan || null } : {}),
        ...(telegramChatId !== undefined ? { telegramChatId: telegramChatId || null } : {}),
        ...(isActive !== undefined && user.role === "SUPER_ADMIN" ? { isActive: Boolean(isActive) } : {}),
      },
    });

    if (latitude !== undefined && longitude !== undefined && user.role === "SUPER_ADMIN") {
      const primaryLoc = existing.locations[0];
      if (primaryLoc) {
        await tx.rPTRALocation.update({
          where: { id: primaryLoc.id },
          data: {
            latitude: parseFloat(latitude),
            longitude: parseFloat(longitude),
            radiusMeters: parseInt(radiusMeters || primaryLoc.radiusMeters, 10),
          },
        });
      } else {
        await tx.rPTRALocation.create({
          data: {
            rptraId: id,
            label: "Titik Utama RPTRA",
            latitude: parseFloat(latitude),
            longitude: parseFloat(longitude),
            radiusMeters: parseInt(radiusMeters || 50, 10),
            isPrimary: true,
            isActive: true,
          },
        });
      }
    }

    return r;
  });

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "RPTRA_UPDATED",
    category: "RPTRA",
    severity: "INFO",
    description: `Data/koordinat RPTRA ${updated.name} diperbarui`,
    ipAddress: meta.ipAddress,
    metadata: { rptraId: id, latitude, longitude, radiusMeters },
  });

  return NextResponse.json({ success: true, rptra: updated });
}

export async function DELETE(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const meta = getClientMeta(request);
  const { id } = await params;

  const rptra = await prisma.rPTRA.update({
    where: { id },
    data: { isActive: false },
  });

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "RPTRA_DEACTIVATED",
    category: "RPTRA",
    severity: "WARNING",
    description: `RPTRA dinonaktifkan: ${rptra.name}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ success: true });
}
