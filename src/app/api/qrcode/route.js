import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { encryptText, generateSecureToken, sha256 } from "@/lib/crypto";
import { logActivity } from "@/lib/audit";
import QRCode from "qrcode";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const rptraId = searchParams.get("rptraId");
  const effectiveRptraId = user.role !== "SUPER_ADMIN" ? user.rptraId : (rptraId || undefined);

  const tokens = await prisma.qRCodeToken.findMany({
    where: {
      ...(effectiveRptraId ? { rptraId: effectiveRptraId } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      rptra: { select: { id: true, name: true } },
      location: { select: { id: true, label: true } },
      _count: { select: { usages: true } },
    },
  });

  return NextResponse.json({ tokens });
}

export async function POST(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const meta = getClientMeta(request);
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Format tidak valid." }, { status: 400 }); }

  const { rptraId, locationId, label, scope, expiresInHours, maxUses, isSingleUse } = body;
  if (!rptraId || !label) return NextResponse.json({ error: "RPTRA dan label wajib diisi." }, { status: 400 });

  if (user.role === "ADMIN_RPTRA" && rptraId !== user.rptraId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const rptra = await prisma.rPTRA.findUnique({
    where: { id: rptraId },
    select: {
      id: true,
      isActive: true,
      locations: {
        where: { isActive: true },
        select: { id: true, isPrimary: true },
      },
    },
  });
  if (!rptra || !rptra.isActive) {
    return NextResponse.json({ error: "RPTRA tidak ditemukan atau tidak aktif." }, { status: 404 });
  }

  const selectedLocation = locationId
    ? rptra.locations.find((location) => location.id === locationId)
    : rptra.locations.find((location) => location.isPrimary) || rptra.locations[0];
  if (locationId && !selectedLocation) {
    return NextResponse.json({ error: "Titik GPS tidak aktif atau bukan milik RPTRA yang dipilih." }, { status: 400 });
  }
  if (!selectedLocation) {
    return NextResponse.json({ error: "RPTRA belum memiliki titik GPS aktif." }, { status: 422 });
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256(rawToken);
  const hours = Math.max(1, Math.min(720, parseInt(expiresInHours) || 24));
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  // Build encrypted payload stored in QR
  const encryptedPayload = encryptText(
    JSON.stringify({ tokenId: "", rptraId, rawToken })
  );

  // Create the token record first to get the ID
  const qrToken = await prisma.qRCodeToken.create({
    data: {
      rptraId,
      locationId: selectedLocation.id,
      tokenHash,
      encryptedToken: "", // placeholder
      label: String(label).trim(),
      scope: scope || "BOTH",
      expiresAt,
      maxUses: maxUses ? parseInt(maxUses) : null,
      isSingleUse: isSingleUse === true,
      createdById: user.id,
    },
  });

  // Re-encrypt with tokenId so server can look up
  const finalPayload = encryptText(
    JSON.stringify({ tokenId: qrToken.id, rptraId, rawToken })
  );

  // Generate QR code SVG
  const qrSvg = await QRCode.toString(finalPayload, { type: "svg", width: 400, margin: 2 });

  await prisma.qRCodeToken.update({
    where: { id: qrToken.id },
    data: { encryptedToken: finalPayload },
  });

  await logActivity({
    userId: user.id, username: user.username, action: "QR_TOKEN_CREATED",
    category: "QR_CODE", severity: "INFO",
    description: `QR Code "${label}" dibuat untuk RPTRA ${rptraId}`,
    ipAddress: meta.ipAddress, metadata: { qrTokenId: qrToken.id, rptraId, expiresAt, scope },
  });

  return NextResponse.json({
    success: true,
    qrToken: { ...qrToken, encryptedToken: finalPayload },
    qrSvg,
  }, { status: 201 });
}
