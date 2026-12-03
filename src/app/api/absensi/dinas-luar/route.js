import { NextResponse } from "next/server";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { detectSuspiciousLocation, haversineDistanceMeters, validateCoordinates } from "@/lib/geo";
import { getAttendanceShift, getWibDateString, getWibMinutesFromMidnight, parseTimeToMinutes } from "@/lib/timezone";
import { logActivity } from "@/lib/audit";

export const dynamic = "force-dynamic";

const MAX_SELFIE_SIZE = 8 * 1024 * 1024;
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

function getSelfieDirectory() {
  return path.join(process.cwd(), "private", "offsite-selfies");
}

export async function POST(request) {
  const { error, user } = await requireApiAuth(["PEGAWAI_PJLP"]);
  if (error) return error;
  if (!user.employeeId) {
    return NextResponse.json({ error: "Profil pegawai tidak ditemukan." }, { status: 404 });
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Data dinas luar tidak valid." }, { status: 400 });
  }

  const punchType = String(formData.get("punchType") || "");
  const latitude = formData.get("latitude");
  const longitude = formData.get("longitude");
  const accuracy = formData.get("accuracy");
  const capturedAtValue = String(formData.get("capturedAt") || "");
  const selfie = formData.get("selfie");

  if (!["CHECK_IN", "CHECK_OUT"].includes(punchType)) {
    return NextResponse.json({ error: "Jenis absensi tidak valid." }, { status: 400 });
  }
  if (!selfie || typeof selfie === "string" || selfie.type !== "image/jpeg") {
    return NextResponse.json({ error: "Selfie harus diambil langsung dari kamera." }, { status: 400 });
  }
  if (!selfie.size || selfie.size > MAX_SELFIE_SIZE) {
    return NextResponse.json({ error: "Ukuran selfie maksimal 8 MB." }, { status: 400 });
  }

  const gps = validateCoordinates({ latitude, longitude, accuracy });
  if (!gps.valid) {
    return NextResponse.json({ error: `Lokasi tidak valid: ${gps.reason}` }, { status: 422 });
  }
  const maxAccuracySetting = await prisma.systemSetting.findUnique({
    where: { key: "max_gps_accuracy_meters" },
  });
  const maxAccuracy = Number(maxAccuracySetting?.value || 150);
  if (gps.accuracy > maxAccuracy) {
    return NextResponse.json({
      error: `Akurasi lokasi terlalu rendah (${Math.round(gps.accuracy)}m). Perbarui lokasi lalu coba lagi.`,
    }, { status: 422 });
  }

  const capturedAt = new Date(capturedAtValue);
  const now = new Date();
  const captureDeltaMs = now.getTime() - capturedAt.getTime();
  if (
    !Number.isFinite(capturedAt.getTime()) ||
    captureDeltaMs > 90_000 ||
    captureDeltaMs < -30_000
  ) {
    return NextResponse.json({
      error: "Selfie sudah terlalu lama atau waktu perangkat tidak sesuai. Ambil selfie baru.",
    }, { status: 422 });
  }

  const image = Buffer.from(await selfie.arrayBuffer());
  if (!image.subarray(0, JPEG_SIGNATURE.length).equals(JPEG_SIGNATURE)) {
    return NextResponse.json({ error: "Berkas selfie bukan gambar JPEG yang valid." }, { status: 400 });
  }

  const employee = await prisma.employee.findUnique({
    where: { id: user.employeeId },
    select: { id: true, fullName: true, rptraId: true, status: true },
  });
  if (!employee || employee.status !== "AKTIF") {
    return NextResponse.json({ error: "Data pegawai tidak aktif atau tidak ditemukan." }, { status: 403 });
  }

  const date = getWibDateString(now);
  const existingAttendance = await prisma.attendance.findUnique({
    where: { employeeId_attendanceDate: { employeeId: employee.id, attendanceDate: date } },
    select: {
      id: true,
      status: true,
      checkInAt: true,
      checkOutAt: true,
      isSuspicious: true,
      suspiciousReason: true,
    },
  });

  if (existingAttendance?.status === "CUTI" || existingAttendance?.status === "LIBUR") {
    return NextResponse.json({
      error: `Status ${existingAttendance.status === "CUTI" ? "cuti" : "libur"} hari ini sudah dicatat.`,
    }, { status: 409 });
  }
  if (punchType === "CHECK_IN" && existingAttendance?.checkInAt) {
    return NextResponse.json({ error: "Anda sudah melakukan absen masuk hari ini." }, { status: 409 });
  }
  if (punchType === "CHECK_OUT" && !existingAttendance?.checkInAt) {
    return NextResponse.json({ error: "Anda belum melakukan absen masuk hari ini." }, { status: 409 });
  }
  if (punchType === "CHECK_OUT" && existingAttendance?.checkOutAt) {
    return NextResponse.json({ error: "Anda sudah melakukan absen pulang hari ini." }, { status: 409 });
  }

  const shift = getAttendanceShift(now);
  let status = existingAttendance?.status || "HADIR";
  let lateMinutes = 0;
  if (punchType === "CHECK_IN") {
    const deadline = parseTimeToMinutes(shift.checkInDeadline);
    const currentMinutes = getWibMinutesFromMidnight(now);
    if (currentMinutes > deadline) {
      status = "TERLAMBAT";
      lateMinutes = currentMinutes - deadline;
    }
  }

  const previousPunch = punchType === "CHECK_OUT"
    ? await prisma.attendancePunch.findUnique({
        where: {
          employeeId_attendanceDate_punchType: {
            employeeId: employee.id,
            attendanceDate: date,
            punchType: "CHECK_IN",
          },
        },
      })
    : null;
  const suspicious = detectSuspiciousLocation({
    latitude: gps.latitude,
    longitude: gps.longitude,
    accuracy: gps.accuracy,
    previousPunch,
    currentTimestamp: now,
  });

  const rptraLocation = await prisma.rPTRALocation.findFirst({
    where: { rptraId: employee.rptraId, isPrimary: true, isActive: true },
    select: { latitude: true, longitude: true },
  });
  const distanceMeters = rptraLocation
    ? haversineDistanceMeters(
        gps.latitude,
        gps.longitude,
        rptraLocation.latitude,
        rptraLocation.longitude
      )
    : null;

  const filename = `${employee.id}-${punchType.toLowerCase()}-${randomUUID()}.jpg`;
  const selfiePath = path.join(getSelfieDirectory(), filename);
  await mkdir(getSelfieDirectory(), { recursive: true });
  await writeFile(selfiePath, image, { flag: "wx" });

  const selfieField = punchType === "CHECK_IN" ? "checkInSelfiePath" : "checkOutSelfiePath";
  const selfieMimeField = punchType === "CHECK_IN" ? "checkInSelfieMimeType" : "checkOutSelfieMimeType";
  const selfieNameField = punchType === "CHECK_IN" ? "checkInSelfieName" : "checkOutSelfieName";
  const locationStatus = suspicious.isSuspicious ? "SUSPICIOUS" : "OFFSITE";
  const meta = getClientMeta(request);

  let attendance;
  try {
    attendance = await prisma.$transaction(async (tx) => {
      const attendanceData = punchType === "CHECK_IN"
        ? {
            checkInAt: now,
            checkInLat: gps.latitude,
            checkInLng: gps.longitude,
            checkInAccuracy: gps.accuracy,
            checkInDistance: distanceMeters,
            checkInLocationStatus: locationStatus,
            checkInDeviceInfo: JSON.stringify({ userAgent: meta.userAgent, accuracy: gps.accuracy, method: "DINAS_LUAR" }),
            status,
            lateMinutes,
            shiftType: shift.shiftType,
          }
        : {
            checkOutAt: now,
            checkOutLat: gps.latitude,
            checkOutLng: gps.longitude,
            checkOutAccuracy: gps.accuracy,
            checkOutDistance: distanceMeters,
            checkOutLocationStatus: locationStatus,
            checkOutDeviceInfo: JSON.stringify({ userAgent: meta.userAgent, accuracy: gps.accuracy, method: "DINAS_LUAR" }),
            isSuspicious: existingAttendance?.isSuspicious || suspicious.isSuspicious,
            suspiciousReason: suspicious.isSuspicious
              ? [existingAttendance?.suspiciousReason, ...suspicious.reasons].filter(Boolean).join("; ")
              : existingAttendance?.suspiciousReason,
          };

      const result = await tx.attendance.upsert({
        where: { employeeId_attendanceDate: { employeeId: employee.id, attendanceDate: date } },
        create: {
          employeeId: employee.id,
          rptraId: employee.rptraId,
          attendanceDate: date,
          isOffsite: true,
          [selfieField]: filename,
          [selfieMimeField]: "image/jpeg",
          [selfieNameField]: `Selfie Dinas Luar ${punchType === "CHECK_IN" ? "Masuk" : "Pulang"}`,
          isSuspicious: suspicious.isSuspicious,
          suspiciousReason: suspicious.isSuspicious ? suspicious.reasons.join("; ") : null,
          ...attendanceData,
        },
        update: {
          isOffsite: true,
          [selfieField]: filename,
          [selfieMimeField]: "image/jpeg",
          [selfieNameField]: `Selfie Dinas Luar ${punchType === "CHECK_IN" ? "Masuk" : "Pulang"}`,
          ...attendanceData,
        },
      });

      await tx.attendancePunch.upsert({
        where: {
          employeeId_attendanceDate_punchType: {
            employeeId: employee.id,
            attendanceDate: date,
            punchType,
          },
        },
        create: {
          attendanceId: result.id,
          employeeId: employee.id,
          attendanceDate: date,
          punchType,
          punchedAt: now,
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracy: gps.accuracy,
          distanceMeters: distanceMeters ?? 0,
          locationStatus,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        update: {
          punchedAt: now,
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracy: gps.accuracy,
          distanceMeters: distanceMeters ?? 0,
          locationStatus,
          qrTokenId: null,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });

      return result;
    });
  } catch (err) {
    await unlink(selfiePath).catch(() => {});
    console.error("[Offsite Attendance Error]", err?.message || err);
    return NextResponse.json({ error: "Absensi dinas luar gagal disimpan. Silakan coba kembali." }, { status: 500 });
  }

  await logActivity({
    userId: user.id,
    username: user.username,
    action: punchType === "CHECK_IN" ? "ABSENSI_DINAS_LUAR_MASUK" : "ABSENSI_DINAS_LUAR_PULANG",
    category: "ABSENSI",
    severity: suspicious.isSuspicious ? "WARNING" : "INFO",
    description: `Absen ${punchType === "CHECK_IN" ? "masuk" : "pulang"} dinas luar: ${employee.fullName} (${date})`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: {
      attendanceId: attendance.id,
      employeeId: employee.id,
      latitude: gps.latitude,
      longitude: gps.longitude,
      accuracy: gps.accuracy,
      distanceFromRptraMeters: distanceMeters,
      isSuspicious: suspicious.isSuspicious,
    },
  });

  return NextResponse.json({
    success: true,
    message: punchType === "CHECK_IN"
      ? "Absen masuk dinas luar berhasil dicatat."
      : "Absen pulang dinas luar berhasil dicatat.",
    data: {
      attendanceId: attendance.id,
      date,
      punchType,
      punchedAt: now.toISOString(),
      latitude: gps.latitude,
      longitude: gps.longitude,
      accuracy: gps.accuracy,
      distanceMeters: distanceMeters === null ? null : Math.round(distanceMeters),
      status,
      shiftType: punchType === "CHECK_IN" ? shift.shiftType : attendance.shiftType,
      isOffsite: true,
      isSuspicious: suspicious.isSuspicious,
    },
  });
}
