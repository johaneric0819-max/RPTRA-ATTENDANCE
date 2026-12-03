import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { haversineDistanceMeters, validateCoordinates, detectSuspiciousLocation } from "@/lib/geo";
import { decryptText, sha256 } from "@/lib/crypto";
import { getWibDateString, getWibShortTime, getWibFormattedDate, getWibMinutesFromMidnight, getWibDayOfWeek, getAttendanceShift } from "@/lib/timezone";
import { logActivity } from "@/lib/audit";
import { dispatchTelegramNotification, formatCheckInMessage, formatCheckOutMessage } from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { error, user } = await requireApiAuth(["PEGAWAI_PJLP", "ADMIN_RPTRA", "SUPER_ADMIN", "KOORDINATOR_PJLP"]);
  if (error) return error;

  const meta = getClientMeta(request);
  const now = new Date(); // Server time
  const dateWib = getWibDateString(now);

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format data tidak valid." }, { status: 400 });
  }

  const { qrPayload, latitude, longitude, accuracy, punchType, holidayConfirmed } = body;

  if (!["CHECK_IN", "CHECK_OUT"].includes(punchType)) {
    return NextResponse.json({ error: "Jenis absensi tidak valid." }, { status: 400 });
  }
  if (!qrPayload || typeof qrPayload !== "string") {
    return NextResponse.json({ error: "Data QR Code tidak valid atau kosong." }, { status: 400 });
  }

  const employee = await prisma.employee.findUnique({ where: { id: user.employeeId } });
  if (!employee || employee.status !== "AKTIF") {
    return NextResponse.json({ error: "Data pegawai tidak aktif atau tidak ditemukan." }, { status: 403 });
  }

  const dayOfWeek = getWibDayOfWeek(now);
  const holiday = await prisma.holiday.findFirst({
    where: {
      date: dateWib,
      OR: [{ rptraId: employee.rptraId }, { rptraId: null }],
    },
  });
  const isWeekend = dayOfWeek === 6 || dayOfWeek === 7;
  const confirmedHoliday = Boolean(holidayConfirmed) && (Boolean(holiday) || isWeekend);
  const isHoliday = Boolean(holiday) || (isWeekend && confirmedHoliday);

  let gpsResult;
  if (!confirmedHoliday) {
    gpsResult = validateCoordinates({ latitude, longitude, accuracy });
  } else {
    gpsResult = {
      valid: true,
      latitude: Number.isFinite(Number(latitude)) ? Number(latitude) : null,
      longitude: Number.isFinite(Number(longitude)) ? Number(longitude) : null,
      accuracy: Number.isFinite(Number(accuracy)) ? Number(accuracy) : 0,
    };
  }

  if (!confirmedHoliday && !gpsResult.valid) {
    await logActivity({
      userId: user.id, username: user.username, action: "ABSENSI_GPS_INVALID",
      category: "ABSENSI", severity: "WARNING",
      description: `GPS tidak valid: ${gpsResult.reason}`,
      ipAddress: meta.ipAddress, metadata: { punchType, reason: gpsResult.reason },
    });
    return NextResponse.json({ error: `GPS tidak valid: ${gpsResult.reason}` }, { status: 422 });
  }

  // Accuracy threshold (configurable; default 150 m)
  const maxAccuracySetting = await prisma.systemSetting.findUnique({ where: { key: "max_gps_accuracy_meters" } });
  const maxAccuracy = Number(maxAccuracySetting?.value || 150);
  if (!confirmedHoliday && accuracy > maxAccuracy) {
    return NextResponse.json({
      error: `Akurasi GPS terlalu rendah (${Math.round(accuracy)}m). Pastikan GPS aktif dan berada di area terbuka.`,
    }, { status: 422 });
  }

  // Decrypt and validate QR Token
  let decrypted;
  try {
    decrypted = decryptText(qrPayload);
    if (!decrypted) throw new Error("Dekripsi gagal");
  } catch {
    return NextResponse.json({ error: "QR Code tidak dapat dibaca atau sudah rusak." }, { status: 422 });
  }

  let tokenData;
  try {
    tokenData = JSON.parse(decrypted);
  } catch {
    return NextResponse.json({ error: "Format QR Code tidak valid." }, { status: 422 });
  }

  if (!tokenData.tokenId || !tokenData.rptraId || !tokenData.rawToken) {
    return NextResponse.json({ error: "Data QR Code tidak lengkap." }, { status: 422 });
  }

  const qrToken = await prisma.qRCodeToken.findUnique({
    where: { id: tokenData.tokenId },
    include: {
      rptra: true,
      location: true,
    },
  });

  if (
    !qrToken ||
    tokenData.rptraId !== qrToken.rptraId ||
    sha256(tokenData.rawToken) !== qrToken.tokenHash
  ) {
    await logActivity({
      userId: user.id, username: user.username, action: "ABSENSI_QR_NOT_FOUND",
      category: "ABSENSI", severity: "WARNING",
      description: `QR Token tidak ditemukan atau hash tidak cocok: ${tokenData.tokenId}`,
      ipAddress: meta.ipAddress, metadata: { tokenId: tokenData.tokenId },
    });
    return NextResponse.json({ error: "QR Code tidak valid atau tidak terdaftar." }, { status: 422 });
  }

  if (!qrToken.isActive) {
    return NextResponse.json({ error: "QR Code ini sudah dinonaktifkan." }, { status: 422 });
  }
  if (!qrToken.rptra.isActive) {
    return NextResponse.json({ error: "Lokasi RPTRA ini sudah tidak aktif." }, { status: 422 });
  }
  if (qrToken.expiresAt <= now) {
    return NextResponse.json({ error: "QR Code sudah kadaluarsa. Hubungi admin RPTRA Anda." }, { status: 422 });
  }
  if (qrToken.maxUses !== null && qrToken.usedCount >= qrToken.maxUses) {
    return NextResponse.json({ error: "QR Code sudah mencapai batas pemakaian." }, { status: 422 });
  }
  // Scope check
  if (qrToken.scope !== "BOTH" && qrToken.scope !== punchType) {
    return NextResponse.json({ error: `QR Code ini hanya untuk ${qrToken.scope === "CHECK_IN" ? "absen masuk" : "absen pulang"}.` }, { status: 422 });
  }

  // A QR may be used by any active employee, but only at its registered location.
  let rptraLocation = qrToken.location;
  if (qrToken.locationId) {
    if (!rptraLocation?.isActive || rptraLocation.rptraId !== qrToken.rptraId) {
      return NextResponse.json({ error: "Titik GPS yang terhubung ke QR Code tidak aktif atau tidak sesuai." }, { status: 422 });
    }
  } else {
    rptraLocation = await prisma.rPTRALocation.findFirst({
      where: { rptraId: qrToken.rptraId, isPrimary: true, isActive: true },
    });
  }

  if (!rptraLocation) {
    return NextResponse.json({ error: "Titik koordinat RPTRA belum dikonfigurasi. Hubungi Super Admin." }, { status: 503 });
  }

  const distanceMeters = confirmedHoliday
    ? 0
    : haversineDistanceMeters(
        gpsResult.latitude,
        gpsResult.longitude,
        rptraLocation.latitude,
        rptraLocation.longitude
      );

  if (!confirmedHoliday && distanceMeters > rptraLocation.radiusMeters) {
    await logActivity({
      userId: user.id, username: user.username, action: "ABSENSI_OUT_OF_RADIUS",
      category: "ABSENSI", severity: "WARNING",
      description: `Absensi ditolak: jarak ${Math.round(distanceMeters)}m dari RPTRA ${qrToken.rptra.name} (radius: ${rptraLocation.radiusMeters}m)`,
      ipAddress: meta.ipAddress,
      metadata: { distanceMeters, radiusMeters: rptraLocation.radiusMeters, lat: gpsResult.latitude, lng: gpsResult.longitude },
    });
    return NextResponse.json({
      error: `Lokasi Anda terlalu jauh dari RPTRA (${Math.round(distanceMeters)} meter). Radius maksimal: ${rptraLocation.radiusMeters} meter. Pastikan Anda berada di dalam area RPTRA.`,
      distanceMeters: Math.round(distanceMeters),
      radiusMeters: rptraLocation.radiusMeters,
    }, { status: 422 });
  }

  // Duplicate check using QRCodeUsage
  const existingUsage = await prisma.qRCodeUsage.findUnique({
    where: {
      qrTokenId_employeeId_attendanceDate_punchType: {
        qrTokenId: qrToken.id,
        employeeId: employee.id,
        attendanceDate: dateWib,
        punchType,
      },
    },
  });
  if (existingUsage && qrToken.isSingleUse) {
    return NextResponse.json({ error: "QR Code ini sudah pernah digunakan untuk absensi ini." }, { status: 409 });
  }

  // Existing today attendance
  const existingAttendance = await prisma.attendance.findUnique({
    where: { employeeId_attendanceDate: { employeeId: employee.id, attendanceDate: dateWib } },
  });

  if (existingAttendance?.status === "CUTI") {
    return NextResponse.json(
      { error: "Status cuti hari ini sudah dicatat. Absensi masuk/pulang tidak dapat dilakukan." },
      { status: 409 }
    );
  }
  if (punchType === "CHECK_OUT" && !existingAttendance?.checkInAt) {
    return NextResponse.json({ error: "Anda belum melakukan absen masuk hari ini." }, { status: 409 });
  }
  if (punchType === "CHECK_IN" && existingAttendance?.checkInAt) {
    return NextResponse.json({
      error: "Anda sudah melakukan absen masuk hari ini.",
      checkInAt: existingAttendance.checkInAt,
    }, { status: 409 });
  }
  if (punchType === "CHECK_OUT" && existingAttendance?.checkOutAt) {
    return NextResponse.json({ error: "Anda sudah melakukan absen pulang hari ini." }, { status: 409 });
  }

  if (holiday && !confirmedHoliday) {
    return NextResponse.json(
      {
        error: `Hari ini adalah hari libur (${holiday.name}). Konfirmasi bahwa Anda sedang libur sebelum melakukan absensi.`,
        requiresHolidayConfirmation: true,
        holidayName: holiday.name,
      },
      { status: 422 }
    );
  }

  const shift = getAttendanceShift(now);
  let attendanceStatus = confirmedHoliday ? "LIBUR" : "HADIR";
  let lateMinutes = 0;
  if (punchType === "CHECK_IN" && !confirmedHoliday) {
    const nowMinutes = getWibMinutesFromMidnight(now);
    const deadlineMinutes = shift.checkInDeadline.split(":").reduce(
      (total, value, index) => total + Number(value) * (index === 0 ? 60 : 1),
      0
    );
    if (nowMinutes > deadlineMinutes) {
      attendanceStatus = "TERLAMBAT";
      lateMinutes = nowMinutes - deadlineMinutes;
    }
  }

  const suspiciousResult = confirmedHoliday
    ? { isSuspicious: false, reasons: [] }
    : detectSuspiciousLocation({
        latitude: gpsResult.latitude,
        longitude: gpsResult.longitude,
        accuracy: gpsResult.accuracy,
        currentTimestamp: now,
      });
  const { isSuspicious, reasons } = suspiciousResult;

  const locationStatus = isSuspicious ? "SUSPICIOUS" : "VALID";
  const deviceInfo = JSON.stringify({
    userAgent: meta.userAgent,
    accuracy: gpsResult.accuracy,
  });

  // Idempotency key for Telegram
  const telegramKey = `${employee.id}:${dateWib}:${punchType}`;
  const chatId = qrToken.rptra.telegramChatId || process.env.TELEGRAM_CHAT_ID || "";

  // Atomic transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create or update attendance record
    const attendanceData = punchType === "CHECK_IN"
      ? {
          checkInAt: now,
          checkInLat: gpsResult.latitude,
          checkInLng: gpsResult.longitude,
          checkInAccuracy: gpsResult.accuracy,
          checkInDistance: distanceMeters,
          checkInQrTokenId: qrToken.id,
          checkInLocationStatus: locationStatus,
          checkInDeviceInfo: deviceInfo,
          status: attendanceStatus,
          lateMinutes,
          shiftType: confirmedHoliday ? "LIBUR" : shift.shiftType,
          isHoliday: isHoliday,
          holidayConfirmed: confirmedHoliday,
          isSuspicious,
          suspiciousReason: isSuspicious ? reasons.join("; ") : null,
        }
      : {
          checkOutAt: now,
          checkOutLat: gpsResult.latitude,
          checkOutLng: gpsResult.longitude,
          checkOutAccuracy: gpsResult.accuracy,
          checkOutDistance: distanceMeters,
          checkOutQrTokenId: qrToken.id,
          checkOutLocationStatus: locationStatus,
          checkOutDeviceInfo: deviceInfo,
          shiftType: existingAttendance?.shiftType || (confirmedHoliday ? "LIBUR" : shift.shiftType),
          isHoliday: existingAttendance?.isHoliday || isHoliday,
          holidayConfirmed: existingAttendance?.holidayConfirmed || confirmedHoliday,
          isSuspicious: existingAttendance?.isSuspicious || isSuspicious,
          suspiciousReason: isSuspicious
            ? (existingAttendance?.suspiciousReason
                ? existingAttendance.suspiciousReason + "; " + reasons.join("; ")
                : reasons.join("; "))
            : existingAttendance?.suspiciousReason,
        };

    const attendance = await tx.attendance.upsert({
      where: { employeeId_attendanceDate: { employeeId: employee.id, attendanceDate: dateWib } },
      create: {
        employeeId: employee.id,
        rptraId: qrToken.rptraId,
        attendanceDate: dateWib,
        ...attendanceData,
      },
      update: attendanceData,
    });

    // Record punch
    await tx.attendancePunch.upsert({
      where: {
        employeeId_attendanceDate_punchType: {
          employeeId: employee.id,
          attendanceDate: dateWib,
          punchType,
        },
      },
      create: {
        attendanceId: attendance.id,
        employeeId: employee.id,
        attendanceDate: dateWib,
        punchType,
        punchedAt: now,
        latitude: gpsResult.latitude,
        longitude: gpsResult.longitude,
        accuracy: gpsResult.accuracy,
        distanceMeters,
        locationStatus,
        qrTokenId: qrToken.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      update: { punchedAt: now },
    });

    // Track QR usage
    await tx.qRCodeUsage.upsert({
      where: {
        qrTokenId_employeeId_attendanceDate_punchType: {
          qrTokenId: qrToken.id,
          employeeId: employee.id,
          attendanceDate: dateWib,
          punchType,
        },
      },
      create: {
        qrTokenId: qrToken.id,
        employeeId: employee.id,
        attendanceDate: dateWib,
        punchType,
      },
      update: { usedAt: now },
    });

    // Update usage count
    await tx.qRCodeToken.update({
      where: { id: qrToken.id },
      data: { usedCount: { increment: 1 } },
    });

    return attendance;
  });

  // Audit log
  await logActivity({
    userId: user.id, username: user.username,
    action: punchType === "CHECK_IN" ? "ABSENSI_MASUK" : "ABSENSI_PULANG",
    category: "ABSENSI", severity: isSuspicious ? "WARNING" : "INFO",
    description: `${punchType === "CHECK_IN" ? "Absen Masuk" : "Absen Pulang"} — ${employee.fullName} @ ${qrToken.rptra.name} (${Math.round(distanceMeters)}m)${isSuspicious ? " ⚠️ SUSPICIOUS" : ""}`,
    ipAddress: meta.ipAddress, userAgent: meta.userAgent,
    metadata: {
      attendanceId: result.id,
      distanceMeters, locationStatus, isSuspicious,
      lat: gpsResult.latitude, lng: gpsResult.longitude, accuracy: gpsResult.accuracy,
    },
  });

  // Check Telegram settings before dispatching notification (non-blocking)
  const tgSetting = await prisma.telegramSetting.findFirst();
  const tgEnabled = tgSetting ? tgSetting.isEnabled : true;
  const shouldNotify =
    tgEnabled &&
    ((punchType === "CHECK_IN" && (tgSetting ? tgSetting.notifyCheckIn : true)) ||
      (punchType === "CHECK_OUT" && (tgSetting ? tgSetting.notifyCheckOut : true)));

  if (shouldNotify) {
    const timeWib = getWibShortTime(now);
    const dateLabel = getWibFormattedDate(now);
    const statusLabel = confirmedHoliday
      ? `Hari Libur${holiday ? ` — ${holiday.name}` : ""}`
      : attendanceStatus === "TERLAMBAT"
        ? `Terlambat (${lateMinutes} menit) — ${shift.label}`
        : `Tepat Waktu — ${shift.label}`;

    const messageText = punchType === "CHECK_IN"
      ? formatCheckInMessage({
          employeeName: employee.fullName, nik: employee.nik,
          rptraName: qrToken.rptra.name, dateLabel, timeWib,
          statusLabel, distanceMeters, latitude: gpsResult.latitude,
          longitude: gpsResult.longitude, isSuspicious,
        })
      : formatCheckOutMessage({
          employeeName: employee.fullName, nik: employee.nik,
          rptraName: qrToken.rptra.name, dateLabel, timeWib,
          distanceMeters, latitude: gpsResult.latitude,
          longitude: gpsResult.longitude, isSuspicious,
        });

    dispatchTelegramNotification({
      attendanceId: result.id,
      rptraId: qrToken.rptraId,
      type: punchType,
      idempotencyKey: telegramKey,
      chatId,
      messageText,
    }).catch(() => {});
  }

  return NextResponse.json({
    success: true,
    message: punchType === "CHECK_IN" ? "Absen masuk berhasil dicatat!" : "Absen pulang berhasil dicatat!",
    data: {
      attendanceId: result.id,
      date: dateWib,
      punchType,
      punchedAt: now.toISOString(),
      rptraName: qrToken.rptra.name,
      status: attendanceStatus,
      lateMinutes,
      shiftType: confirmedHoliday ? "LIBUR" : shift.shiftType,
      shiftLabel: confirmedHoliday ? "Hari Libur" : shift.label,
      isHoliday,
      holidayConfirmed: confirmedHoliday,
      distanceMeters: Math.round(distanceMeters),
      radiusMeters: rptraLocation.radiusMeters,
      locationStatus,
      isSuspicious,
      suspiciousReasons: isSuspicious ? reasons : [],
    },
  });
}
