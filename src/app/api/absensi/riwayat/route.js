import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getWibDateString } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth(["PEGAWAI_PJLP", "KOORDINATOR_PJLP", "ADMIN_RPTRA", "SUPER_ADMIN"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(50, Math.max(5, parseInt(searchParams.get("limit") || "10", 10)));
  const skip = (page - 1) * limit;

  // Scoped to employee
  const employeeId = user.employeeId;
  if (!employeeId) {
    return NextResponse.json({ error: "Profil pegawai tidak ditemukan." }, { status: 404 });
  }

  const whereBase = { employeeId };
  const monthParam = searchParams.get("month");
  const yearParam = searchParams.get("year");

  let dateFilter = {};
  if (yearParam && monthParam) {
    const year = String(yearParam).padStart(4, "0");
    const month = String(monthParam).padStart(2, "0");
    dateFilter = {
      attendanceDate: {
        gte: `${year}-${month}-01`,
        lte: `${year}-${month}-31`,
      },
    };
  } else if (yearParam) {
    dateFilter = {
      attendanceDate: {
        gte: `${yearParam}-01-01`,
        lte: `${yearParam}-12-31`,
      },
    };
  }

  const where = { ...whereBase, ...dateFilter };
  const [records, total] = await Promise.all([
    prisma.attendance.findMany({
      where,
      orderBy: { attendanceDate: "desc" },
      skip,
      take: limit,
      select: {
        id: true, attendanceDate: true, status: true, lateMinutes: true,
        checkInAt: true, checkOutAt: true,
        checkInLat: true, checkInLng: true, checkInAccuracy: true, checkInDistance: true, checkInLocationStatus: true,
        checkOutLat: true, checkOutLng: true, checkOutAccuracy: true, checkOutDistance: true, checkOutLocationStatus: true,
        isSuspicious: true, notes: true, isCorrected: true,
        rptra: { select: { name: true } },
      },
    }),
    prisma.attendance.count({ where }),
  ]);

  // Summary
  const allRecords = await prisma.attendance.findMany({
    where,
    select: { status: true, lateMinutes: true },
  });
  const summary = {
    totalHadir: allRecords.filter((r) => ["HADIR", "TERLAMBAT"].includes(r.status)).length,
    totalTerlambat: allRecords.filter((r) => r.status === "TERLAMBAT").length,
    totalTidakHadir: allRecords.filter((r) => r.status === "TIDAK_HADIR").length,
    totalIzin: allRecords.filter((r) => r.status === "IZIN").length,
    totalSakit: allRecords.filter((r) => r.status === "SAKIT").length,
    totalMenitTerlambat: allRecords.reduce((s, r) => s + (r.lateMinutes || 0), 0),
  };

  return NextResponse.json({
    records,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    summary,
  });
}
