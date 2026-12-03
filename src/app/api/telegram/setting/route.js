import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { getTelegramBotProfile, dispatchTelegramNotification } from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function GET() {
  const { error } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const setting = await prisma.telegramSetting.findFirst();
  const botProfile = await getTelegramBotProfile();

  return NextResponse.json({
    setting: setting || {
      botName: "Absensi PJLP RPTRA Bot",
      defaultChatId: process.env.TELEGRAM_CHAT_ID || "",
      isEnabled: true,
      notifyCheckIn: true,
      notifyCheckOut: true,
      notifySuspicious: true,
    },
    botConfigured: !!process.env.TELEGRAM_BOT_TOKEN,
    botProfile,
  });
}

export async function PUT(request) {
  const { error } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Format tidak valid." }, { status: 400 }); }

  const { botName, defaultChatId, isEnabled, notifyCheckIn, notifyCheckOut, notifySuspicious } = body;

  const existing = await prisma.telegramSetting.findFirst();
  const data = {
    botName: botName || "Absensi PJLP RPTRA Bot",
    defaultChatId: defaultChatId || null,
    isEnabled: isEnabled !== false,
    notifyCheckIn: notifyCheckIn !== false,
    notifyCheckOut: notifyCheckOut !== false,
    notifySuspicious: notifySuspicious !== false,
    lastStatus: "configured",
    lastConnectedAt: new Date(),
  };

  const setting = existing
    ? await prisma.telegramSetting.update({ where: { id: existing.id }, data })
    : await prisma.telegramSetting.create({ data });

  return NextResponse.json({ success: true, setting });
}

export async function POST(request) {
  // Test notification
  const { error } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  let body;
  try { body = await request.json(); } catch { body = {}; }
  const { chatId } = body;

  const targetChatId = chatId || process.env.TELEGRAM_CHAT_ID || "";
  if (!targetChatId) {
    return NextResponse.json({ error: "Chat ID belum dikonfigurasi." }, { status: 400 });
  }

  const result = await dispatchTelegramNotification({
    type: "TEST",
    idempotencyKey: `test:${Date.now()}`,
    chatId: targetChatId,
    messageText: `🤖 <b>Tes Notifikasi — Absensi Digital PJLP RPTRA</b>\n\n✅ Koneksi Telegram Bot berhasil!\nSistem absensi siap mengirimkan notifikasi otomatis.\n\n<i>Pesan ini dikirim pada: ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</i>`,
  });

  if (result?.status === "SENT") {
    return NextResponse.json({ success: true, message: "Notifikasi test berhasil dikirim!" });
  }

  return NextResponse.json({
    success: false,
    error: result?.lastError || "Gagal mengirim notifikasi test.",
  }, { status: 502 });
}
