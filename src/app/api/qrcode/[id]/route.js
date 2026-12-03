import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { logActivity } from "@/lib/audit";
import QRCode from "qrcode";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;
  const { id } = await params;

  const token = await prisma.qRCodeToken.findUnique({
    where: { id },
    include: { rptra: true, location: true },
  });
  if (!token) return NextResponse.json({ error: "Token tidak ditemukan." }, { status: 404 });
  if (user.role === "ADMIN_RPTRA" && token.rptraId !== user.rptraId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  // Regenerate QR image on demand
  const qrSvg = await QRCode.toString(token.encryptedToken, { type: "svg", width: 500, margin: 2 });
  const qrPng = await QRCode.toDataURL(token.encryptedToken, { width: 500, margin: 2 });

  return NextResponse.json({ token, qrSvg, qrPng });
}

export async function PUT(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;
  const meta = getClientMeta(request);
  const { id } = await params;

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Format tidak valid." }, { status: 400 }); }

  const token = await prisma.qRCodeToken.findUnique({ where: { id } });
  if (!token) return NextResponse.json({ error: "Token tidak ditemukan." }, { status: 404 });
  if (user.role === "ADMIN_RPTRA" && token.rptraId !== user.rptraId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const updated = await prisma.qRCodeToken.update({
    where: { id },
    data: { isActive: body.isActive !== undefined ? body.isActive : token.isActive },
  });

  await logActivity({
    userId: user.id, username: user.username, action: "QR_TOKEN_UPDATED",
    category: "QR_CODE", severity: "INFO",
    description: `QR Code "${token.label}" diperbarui`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ success: true, token: updated });
}
