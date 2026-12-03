import prisma from "./prisma";

function getTelegramBotToken() {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
}

export function isTelegramTokenConfigured() {
  return Boolean(getTelegramBotToken());
}

export function formatCheckInMessage({
  employeeName,
  nik,
  rptraName,
  dateLabel,
  timeWib,
  statusLabel,
  distanceMeters,
  latitude,
  longitude,
  isSuspicious = false,
}) {
  const suspiciousLine = isSuspicious
    ? "\n⚠️ Peringatan: Terdeteksi anomali/indikasi manipulasi GPS (perlu tinjauan admin)"
    : "";

  return [
    "🔔 <b>ABSENSI MASUK PJLP RPTRA</b>",
    "",
    `Nama: ${escapeHtml(employeeName)}`,
    `NIK: ${escapeHtml(nik)}`,
    `RPTRA: ${escapeHtml(rptraName)}`,
    `Tanggal: ${escapeHtml(dateLabel)}`,
    `Jam Masuk: ${escapeHtml(timeWib)} WIB`,
    `Status: ${escapeHtml(statusLabel)}`,
    `Jarak Lokasi: ${Math.round(distanceMeters)} meter`,
    "",
    "📍 <b>Lokasi GPS:</b>",
    `Latitude: ${latitude}`,
    `Longitude: ${longitude}`,
    "",
    "<b>Status Validasi:</b>",
    "✅ QR Code Valid",
    "✅ GPS Valid",
    "✅ Absensi Berhasil",
  ].join("\n") + suspiciousLine;
}

export function formatCheckOutMessage({
  employeeName,
  nik,
  rptraName,
  dateLabel,
  timeWib,
  distanceMeters,
  latitude,
  longitude,
  isSuspicious = false,
}) {
  const suspiciousLine = isSuspicious
    ? "\n⚠️ Peringatan: Terdeteksi anomali/indikasi manipulasi GPS (perlu tinjauan admin)"
    : "";

  return [
    "🔔 <b>ABSENSI PULANG PJLP RPTRA</b>",
    "",
    `Nama: ${escapeHtml(employeeName)}`,
    `NIK: ${escapeHtml(nik)}`,
    `RPTRA: ${escapeHtml(rptraName)}`,
    `Tanggal: ${escapeHtml(dateLabel)}`,
    `Jam Pulang: ${escapeHtml(timeWib)} WIB`,
    `Jarak Lokasi: ${Math.round(distanceMeters)} meter`,
    "",
    "📍 <b>Lokasi GPS:</b>",
    `Latitude: ${latitude}`,
    `Longitude: ${longitude}`,
    "",
    "<b>Status:</b>",
    "✅ QR Code Valid",
    "✅ GPS Valid",
    "✅ Absensi Pulang Berhasil",
  ].join("\n") + suspiciousLine;
}

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function callTelegramSendMessage(token, chatId, text) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data?.description || `HTTP ${res.status}`);
    }
    return data.result;
  } finally {
    clearTimeout(timer);
  }
}

export async function getTelegramBotProfile() {
  const token = getTelegramBotToken();
  if (!token) {
    return { configured: false, ok: false, error: "TELEGRAM_BOT_TOKEN belum dikonfigurasi di .env" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { configured: true, ok: false, error: data?.description || "Gagal terhubung ke Telegram API" };
    }
    return { configured: true, ok: true, bot: data.result };
  } catch (err) {
    return { configured: true, ok: false, error: err?.message || "Koneksi timeout" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Enqueues and delivers a Telegram notification with idempotency and retry.
 * Never throws so attendance transactions remain completely safe.
 */
export async function dispatchTelegramNotification({
  attendanceId = null,
  rptraId = null,
  type = "CHECK_IN",
  idempotencyKey,
  chatId,
  messageText,
}) {
  try {
    const existing = await prisma.telegramNotification.findUnique({
      where: { idempotencyKey },
    });
    if (existing && existing.status === "SENT") {
      return existing;
    }

    const record = existing
      ? existing
      : await prisma.telegramNotification.create({
          data: {
            attendanceId,
            rptraId,
            type,
            idempotencyKey,
            chatId: chatId || "",
            messageText,
            status: "PENDING",
          },
        });

    return await attemptNotificationDelivery(record.id);
  } catch (err) {
    console.error("[Telegram Dispatch Error]", err?.message || err);
    return null;
  }
}

export async function attemptNotificationDelivery(notificationId) {
  const record = await prisma.telegramNotification.findUnique({
    where: { id: notificationId },
  });
  if (!record) return null;
  if (record.status === "SENT") return record;

  const token = getTelegramBotToken();
  if (!token) {
    return prisma.telegramNotification.update({
      where: { id: record.id },
      data: {
        status: "FAILED",
        attempts: record.attempts + 1,
        lastError: "TELEGRAM_BOT_TOKEN belum diset pada environment variable server.",
      },
    });
  }

  if (!record.chatId) {
    return prisma.telegramNotification.update({
      where: { id: record.id },
      data: {
        status: "FAILED",
        attempts: record.attempts + 1,
        lastError: "Chat ID grup/penerima Telegram belum dikonfigurasi.",
      },
    });
  }

  let lastError = null;
  let attempts = record.attempts;
  const maxRetries = Math.max(1, record.maxAttempts - record.attempts);

  for (let i = 0; i < maxRetries; i++) {
    attempts += 1;
    try {
      const result = await callTelegramSendMessage(
        token,
        record.chatId,
        record.messageText
      );
      return await prisma.telegramNotification.update({
        where: { id: record.id },
        data: {
          status: "SENT",
          attempts,
          lastError: null,
          telegramMessageId: String(result?.message_id || ""),
          sentAt: new Date(),
        },
      });
    } catch (err) {
      lastError = err?.message || "Gagal mengirim pesan Telegram";
      if (i < maxRetries - 1) {
        await new Promise((r) => setTimeout(r, 700 * (i + 1)));
      }
    }
  }

  return prisma.telegramNotification.update({
    where: { id: record.id },
    data: {
      status: "FAILED",
      attempts,
      lastError,
    },
  });
}
