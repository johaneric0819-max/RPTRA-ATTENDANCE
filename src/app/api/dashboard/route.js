import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getScopedRptraId } from "@/lib/auth";
import { getWibDateString, getWibDateSequence, getWibShortTime } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth([
    "SUPER_ADMIN",
    "ADMIN_RPTRA",
    "KOORDINATOR_PJLP",
  ]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const rptraIdParam = searchParams.get("rptraId");
  const dateParam = searchParams.get("date") || getWibDateString();
  const effectiveRptraId = getScopedRptraId(user, rptraIdParam);

  const rptraFilter =
    effectiveRptraId && effectiveRptraId !== "__NONE__"
      ? { rptraId: effectiveRptraId }
      : {};
  const rptraEmployeeFilter =
    effectiveRptraId && effectiveRptraId !== "__NONE__"
      ? { rptraId: effectiveRptraId }
      : {};

  // Active employees in scope
  const activeEmployees = await prisma.employee.findMany({
    where: { status: "AKTIF", ...rptraEmployeeFilter },
    select: {
      id: true,
      fullName: true,
      nik: true,
      position: true,
      photoUrl: true,
      rptra: { select: { id: true, name: true } },
    },
    orderBy: { fullName: "asc" },
  });

  const totalEmployees = activeEmployees.length;

  // Attendance records for selected date
  const todayAttendances = await prisma.attendance.findMany({
    where: { attendanceDate: dateParam, ...rptraFilter },
    select: {
      id: true,
      employeeId: true,
      status: true,
      lateMinutes: true,
      checkInAt: true,
      checkOutAt: true,
      checkInDistance: true,
      isSuspicious: true,
      employee: {
        select: { id: true, fullName: true, nik: true, position: true, photoUrl: true },
      },
      rptra: { select: { id: true, name: true } },
    },
    orderBy: { checkInAt: "desc" },
  });

  const attendedEmployeeIds = new Set(todayAttendances.map((a) => a.employeeId));

  const hadirRecords = todayAttendances.filter((a) =>
    ["HADIR", "TERLAMBAT"].includes(a.status)
  );
  const hadirCount = hadirRecords.length;
  const terlambatRecords = todayAttendances.filter((a) => a.status === "TERLAMBAT");
  const terlambatCount = terlambatRecords.length;
  const sudahPulangCount = todayAttendances.filter((a) => a.checkOutAt !== null).length;
  const belumPulangCount = Math.max(0, hadirCount - sudahPulangCount);
  const tidakHadirCount = todayAttendances.filter(
    (a) => a.status === "TIDAK_HADIR"
  ).length;
  const izinSakitCount = todayAttendances.filter((a) =>
    ["IZIN", "SAKIT", "CUTI"].includes(a.status)
  ).length;
  const belumHadirEmployees = activeEmployees.filter(
    (emp) => !attendedEmployeeIds.has(emp.id)
  );
  const belumHadirCount = belumHadirEmployees.length;
  const attendancePercentage =
    totalEmployees > 0 ? Math.round((hadirCount / totalEmployees) * 1000) / 10 : 0;

  // Daily chart (hourly check-in distribution for selected date, 05:00 - 18:00 WIB)
  const hourlyBuckets = {};
  for (let h = 5; h <= 18; h++) {
    const label = `${String(h).padStart(2, "0")}:00`;
    hourlyBuckets[label] = { hour: label, tepatWaktu: 0, terlambat: 0, pulang: 0 };
  }
  todayAttendances.forEach((a) => {
    if (a.checkInAt) {
      const hh = getWibShortTime(a.checkInAt).slice(0, 2);
      const key = `${hh}:00`;
      if (hourlyBuckets[key]) {
        if (a.status === "TERLAMBAT") hourlyBuckets[key].terlambat += 1;
        else hourlyBuckets[key].tepatWaktu += 1;
      }
    }
    if (a.checkOutAt) {
      const hh = getWibShortTime(a.checkOutAt).slice(0, 2);
      const key = `${hh}:00`;
      if (hourlyBuckets[key]) hourlyBuckets[key].pulang += 1;
    }
  });
  const dailyChart = Object.values(hourlyBuckets);

  // Weekly chart data (last 7 days)
  const weekDates = getWibDateSequence(7, dateParam);
  const weeklyRaw = await prisma.attendance.groupBy({
    by: ["attendanceDate", "status"],
    where: {
      attendanceDate: { in: weekDates },
      ...rptraFilter,
    },
    _count: { id: true },
  });

  const weeklyMap = {};
  weekDates.forEach((d) => {
    weeklyMap[d] = { hadir: 0, terlambat: 0, tidak_hadir: 0 };
  });
  weeklyRaw.forEach(({ attendanceDate, status, _count }) => {
    if (!weeklyMap[attendanceDate])
      weeklyMap[attendanceDate] = { hadir: 0, terlambat: 0, tidak_hadir: 0 };
    if (status === "HADIR") weeklyMap[attendanceDate].hadir += _count.id;
    else if (status === "TERLAMBAT") weeklyMap[attendanceDate].terlambat += _count.id;
    else if (status === "TIDAK_HADIR") weeklyMap[attendanceDate].tidak_hadir += _count.id;
  });
  const weeklyChart = weekDates.map((d) => ({
    date: d,
    label: d.slice(5),
    ...weeklyMap[d],
  }));

  // Monthly chart (last 30 days)
  const monthDates = getWibDateSequence(30, dateParam);
  const monthlyRaw = await prisma.attendance.groupBy({
    by: ["attendanceDate", "status"],
    where: { attendanceDate: { in: monthDates }, ...rptraFilter },
    _count: { id: true },
  });
  const monthlyMap = {};
  monthDates.forEach((d) => {
    monthlyMap[d] = { hadir: 0, terlambat: 0, tidak_hadir: 0 };
  });
  monthlyRaw.forEach(({ attendanceDate, status, _count }) => {
    if (!monthlyMap[attendanceDate])
      monthlyMap[attendanceDate] = { hadir: 0, terlambat: 0, tidak_hadir: 0 };
    if (status === "HADIR") monthlyMap[attendanceDate].hadir += _count.id;
    else if (status === "TERLAMBAT") monthlyMap[attendanceDate].terlambat += _count.id;
    else if (status === "TIDAK_HADIR") monthlyMap[attendanceDate].tidak_hadir += _count.id;
  });
  const monthlyChart = monthDates.map((d) => ({
    date: d,
    label: d.slice(8),
    ...monthlyMap[d],
  }));

  const mapRow = (a) => ({
    id: a.id,
    employeeId: a.employeeId,
    employeeName: a.employee.fullName,
    nik: a.employee.nik,
    position: a.employee.position,
    rptraName: a.rptra.name,
    status: a.status,
    checkInAt: a.checkInAt,
    checkOutAt: a.checkOutAt,
    lateMinutes: a.lateMinutes,
    checkInDistance: a.checkInDistance,
    isSuspicious: a.isSuspicious,
  });

  const rptraList = await prisma.rPTRA.findMany({
    where: {
      isActive: true,
      ...(user.role !== "SUPER_ADMIN" && user.rptraId ? { id: user.rptraId } : {}),
    },
    select: { id: true, name: true, code: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({
    stats: {
      totalEmployees,
      hadirCount,
      belumHadirCount,
      terlambatCount,
      sudahPulangCount,
      belumPulangCount,
      tidakHadirCount,
      izinSakitCount,
      attendancePercentage,
      date: dateParam,
    },
    dailyChart,
    weeklyChart,
    monthlyChart,
    recentAttendances: todayAttendances.slice(0, 12).map(mapRow),
    sudahAbsenList: hadirRecords.slice(0, 25).map(mapRow),
    terlambatList: terlambatRecords.slice(0, 25).map(mapRow),
    belumAbsenList: belumHadirEmployees.slice(0, 25).map((e) => ({
      id: e.id,
      employeeName: e.fullName,
      nik: e.nik,
      position: e.position,
      rptraName: e.rptra.name,
    })),
    rptraList,
  });
}
