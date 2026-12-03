import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getWibDateString } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const rptraIdParam = searchParams.get("rptraId");
  const monthParam = searchParams.get("month");
  const yearParam = searchParams.get("year");
  const type = searchParams.get("type") || "monthly";

  const effectiveRptraId =
    user.role !== "SUPER_ADMIN" ? user.rptraId : (rptraIdParam || undefined);

  const year = yearParam || getWibDateString().slice(0, 4);
  const month = monthParam || getWibDateString().slice(5, 7);

  let dateFrom, dateTo;
  if (type === "monthly") {
    dateFrom = `${year}-${month}-01`;
    dateTo = `${year}-${month}-31`;
  } else if (type === "yearly") {
    dateFrom = `${year}-01-01`;
    dateTo = `${year}-12-31`;
  } else {
    dateFrom = `${year}-${month}-01`;
    dateTo = `${year}-${month}-31`;
  }

  const where = {
    attendanceDate: { gte: dateFrom, lte: dateTo },
    ...(effectiveRptraId ? { rptraId: effectiveRptraId } : {}),
  };

  const records = await prisma.attendance.findMany({
    where,
    select: {
      id: true, attendanceDate: true, status: true, lateMinutes: true,
      checkInAt: true, checkOutAt: true, checkInDistance: true, checkOutDistance: true,
      isCorrected: true, notes: true,
      employee: { select: { id: true, fullName: true, nik: true, position: true } },
      rptra: { select: { id: true, name: true } },
    },
    orderBy: [{ employee: { fullName: "asc" } }, { attendanceDate: "asc" }],
  });

  // Build per-employee summary
  const employeeMap = {};
  for (const r of records) {
    const empId = r.employee.id;
    if (!employeeMap[empId]) {
      employeeMap[empId] = {
        employee: r.employee,
        rptra: r.rptra,
        hadir: 0, terlambat: 0, tidakHadir: 0, izin: 0, sakit: 0, cuti: 0,
        totalMenitTerlambat: 0,
        records: [],
      };
    }
    const e = employeeMap[empId];
    if (r.status === "HADIR") e.hadir++;
    else if (r.status === "TERLAMBAT") { e.terlambat++; e.hadir++; }
    else if (r.status === "TIDAK_HADIR") e.tidakHadir++;
    else if (r.status === "IZIN") e.izin++;
    else if (r.status === "SAKIT") e.sakit++;
    else if (r.status === "CUTI") e.cuti++;
    e.totalMenitTerlambat += r.lateMinutes || 0;
    e.records.push(r);
  }

  return NextResponse.json({
    summary: Object.values(employeeMap).map((e) => ({
      employee: e.employee,
      rptra: e.rptra,
      hadir: e.hadir,
      terlambat: e.terlambat,
      tidakHadir: e.tidakHadir,
      izin: e.izin,
      sakit: e.sakit,
      totalMenitTerlambat: e.totalMenitTerlambat,
    })),
    records,
    period: { dateFrom, dateTo, year, month, type },
    totalRecords: records.length,
  });
}
