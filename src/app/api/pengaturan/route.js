import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

export const dynamic = "force-dynamic";

const DEFAULT_SETTINGS = [
  { key: "institution_name", value: "Dinas PPAPP Provinsi DKI Jakarta — Pengelola RPTRA", description: "Nama instansi resmi pada kop laporan" },
  { key: "max_gps_accuracy_meters", value: "150", description: "Batas toleransi akurasi GPS maksimal (meter)" },
  { key: "default_radius_meters", value: "50", description: "Radius default lokasi RPTRA (meter)" },
  { key: "default_qr_validity_hours", value: "24", description: "Masa berlaku default QR Code (jam)" },
  { key: "suspicious_speed_kmh", value: "120", description: "Ambang batas kecepatan perpindahan GPS mencurigakan (km/jam)" },
  { key: "session_expiry_hours", value: "12", description: "Masa berlaku sesi login (jam)" },
];

export async function GET() {
  const { error } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const [rawSettings, schedules, holidays, rptraList] = await Promise.all([
    prisma.systemSetting.findMany({ orderBy: { key: "asc" } }),
    prisma.workSchedule.findMany({
      include: { rptra: { select: { id: true, name: true } } },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
    }),
    prisma.holiday.findMany({
      include: { rptra: { select: { id: true, name: true } } },
      orderBy: { date: "asc" },
    }),
    prisma.rPTRA.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const map = Object.fromEntries(rawSettings.map((s) => [s.key, s.value]));
  const settings = DEFAULT_SETTINGS.map((d) => ({
    ...d,
    value: map[d.key] ?? d.value,
  }));

  return NextResponse.json({ settings, schedules, holidays, rptraList });
}

export async function PUT(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const meta = getClientMeta(request);
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format tidak valid." }, { status: 400 });
  }

  if (Array.isArray(body.settings)) {
    for (const item of body.settings) {
      await prisma.systemSetting.upsert({
        where: { key: item.key },
        create: { key: item.key, value: String(item.value), description: item.description || null },
        update: { value: String(item.value) },
      });
    }
  }

  if (body.schedule) {
    const s = body.schedule;
    if (s.id) {
      await prisma.workSchedule.update({
        where: { id: s.id },
        data: {
          name: s.name,
          workDays: s.workDays,
          checkInStart: s.checkInStart,
          checkInDeadline: s.checkInDeadline,
          lateToleranceMin: parseInt(s.lateToleranceMin || 0, 10),
          checkOutTime: s.checkOutTime,
          isActive: s.isActive !== false,
        },
      });
    } else {
      await prisma.workSchedule.create({
        data: {
          rptraId: s.rptraId || null,
          name: s.name,
          workDays: s.workDays || [1, 2, 3, 4, 5, 6],
          checkInStart: s.checkInStart || "06:00",
          checkInDeadline: s.checkInDeadline || "08:00",
          lateToleranceMin: parseInt(s.lateToleranceMin || 0, 10),
          checkOutTime: s.checkOutTime || "16:00",
          isDefault: !s.rptraId,
          isActive: true,
        },
      });
    }
  }

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "SYSTEM_SETTINGS_UPDATED",
    category: "SYSTEM",
    severity: "INFO",
    description: "Konfigurasi sistem atau jadwal kerja diperbarui",
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ success: true });
}
