import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import QRCode from "qrcode";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const { rptraId } = await params;
  if (user.role === "ADMIN_RPTRA" && rptraId !== user.rptraId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const rptra = await prisma.rPTRA.findUnique({
    where: { id: rptraId },
    include: { locations: { where: { isPrimary: true }, take: 1 } },
  });
  if (!rptra) {
    return NextResponse.json({ error: "RPTRA tidak ditemukan." }, { status: 404 });
  }

  const activeToken = await prisma.qRCodeToken.findFirst({
    where: {
      rptraId,
      isActive: true,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!activeToken) {
    return NextResponse.json({ rptra, activeToken: null, qrPng: null });
  }

  const qrPng = await QRCode.toDataURL(activeToken.encryptedToken, {
    width: 600,
    margin: 2,
    color: { dark: "#0B1528", light: "#FFFFFF" },
  });

  return NextResponse.json({
    rptra,
    activeToken: {
      id: activeToken.id,
      label: activeToken.label,
      scope: activeToken.scope,
      expiresAt: activeToken.expiresAt,
      usedCount: activeToken.usedCount,
    },
    qrPng,
  });
}
