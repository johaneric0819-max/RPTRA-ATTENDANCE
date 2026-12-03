import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getScopedRptraId } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(100, parseInt(searchParams.get("limit") || "20", 10));
  const skip = (page - 1) * limit;

  const search = searchParams.get("search") || "";
  const rptraIdParam = searchParams.get("rptraId");
  const statusParam = searchParams.get("status");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");
  const monthParam = searchParams.get("month");
  const yearParam = searchParams.get("year");
  const terlambat = searchParams.get("terlambat");

  const effectiveRptraId = getScopedRptraId(user, rptraIdParam);
  const rptraFilter = effectiveRptraId && effectiveRptraId !== "__NONE__"
    ? { rptraId: effectiveRptraId }
    : {};

  const employeeFilter = search
    ? { employee: { OR: [{ fullName: { contains: search, mode: "insensitive" } }, { nik: { contains: search } }] } }
    : {};

  let dateFilter = {};
  if (dateFrom && dateTo) {
    dateFilter = { attendanceDate: { gte: dateFrom, lte: dateTo } };
  } else if (dateFrom) {
    dateFilter = { attendanceDate: { gte: dateFrom } };
  } else if (monthParam && yearParam) {
    const y = String(yearParam).padStart(4, "0");
    const m = String(monthParam).padStart(2, "0");
    dateFilter = { attendanceDate: { gte: `${y}-${m}-01`, lte: `${y}-${m}-31` } };
  } else if (yearParam) {
    dateFilter = { attendanceDate: { gte: `${yearParam}-01-01`, lte: `${yearParam}-12-31` } };
  }

  const statusFilter = statusParam ? { status: statusParam } : {};
  const terlambatFilter = terlambat === "1" ? { lateMinutes: { gt: 0 } } : {};

  const where = {
    ...rptraFilter,
    ...employeeFilter,
    ...dateFilter,
    ...statusFilter,
    ...terlambatFilter,
  };

  const [records, total] = await Promise.all([
    prisma.attendance.findMany({
      where,
      orderBy: [{ attendanceDate: "desc" }, { checkInAt: "desc" }],
      skip,
      take: limit,
      select: {
        id: true, attendanceDate: true, status: true, lateMinutes: true,
        leaveProofName: true,
        isOffsite: true,
        checkInAt: true, checkOutAt: true,
        checkInDistance: true, checkOutDistance: true,
        checkInLocationStatus: true, checkOutLocationStatus: true,
        checkInAccuracy: true, checkInLat: true, checkInLng: true,
        checkOutLat: true, checkOutLng: true,
        isSuspicious: true, isCorrected: true, notes: true,
        employee: { select: { id: true, fullName: true, nik: true, position: true, photoUrl: true } },
        rptra: { select: { id: true, name: true } },
      },
    }),
    prisma.attendance.count({ where }),
  ]);

  return NextResponse.json({
    records,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}
