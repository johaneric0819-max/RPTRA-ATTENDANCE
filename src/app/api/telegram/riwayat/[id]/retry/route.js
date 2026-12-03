import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { attemptNotificationDelivery } from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const { error } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;
  const { id } = await params;

  const notif = await prisma.telegramNotification.findUnique({ where: { id } });
  if (!notif) return NextResponse.json({ error: "Notifikasi tidak ditemukan." }, { status: 404 });
  if (notif.status === "SENT") return NextResponse.json({ success: true, message: "Sudah terkirim." });

  // Reset attempt count to allow retry
  await prisma.telegramNotification.update({
    where: { id },
    data: { attempts: 0, status: "PENDING", maxAttempts: notif.maxAttempts + 1 },
  });

  const result = await attemptNotificationDelivery(id);
  return NextResponse.json({ success: result?.status === "SENT", status: result?.status, error: result?.lastError });
}
