import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getWibDateString, getWibDayOfWeek, getAttendanceShift } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date") || getWibDateString();

  // Find employee record
  if (!user.employeeId) {
    return NextResponse.json({ error: "Profil pegawai tidak ditemukan." }, { status: 404 });
  }

  const employee = await prisma.employee.findUnique({
    where: { id: user.employeeId },
    include: {
      rptra: {
        include: {
          locations: { where: { isPrimary: true, isActive: true }, take: 1 },
        },
      },
    },
  });

  if (!employee) {
    return NextResponse.json({ error: "Data pegawai tidak ditemukan." }, { status: 404 });
  }

  const todayRecord = await prisma.attendance.findUnique({
    where: {
      employeeId_attendanceDate: {
        employeeId: employee.id,
        attendanceDate: dateParam,
      },
    },
  });

  // Active QR token for this RPTRA
  const activeQr = await prisma.qRCodeToken.findFirst({
    where: {
      rptraId: employee.rptraId,
      isActive: true,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, label: true, expiresAt: true },
  });

  const workSchedule = await prisma.workSchedule.findFirst({
    where: {
      OR: [{ rptraId: employee.rptraId }, { isDefault: true }],
      isActive: true,
    },
    orderBy: { rptraId: "desc" }, // prefer RPTRA-specific over default
  });

  const recentAttendances = await prisma.attendance.findMany({
    where: { employeeId: employee.id },
    orderBy: { attendanceDate: "desc" },
    take: 10,
    select: {
      id: true,
      attendanceDate: true,
      status: true,
      shiftType: true,
      isHoliday: true,
      leaveProofName: true,
      isOffsite: true,
      checkInSelfieName: true,
      checkOutSelfieName: true,
      lateMinutes: true,
      checkInAt: true,
      checkOutAt: true,
      checkInDistance: true,
      checkOutDistance: true,
      checkInLocationStatus: true,
      checkOutLocationStatus: true,
      isSuspicious: true,
    },
  });

  const rptraLocation = employee.rptra.locations[0] || null;
  const registeredRptras = await prisma.rPTRA.findMany({
    where: { isActive: true, locations: { some: { isActive: true } } },
    select: {
      id: true,
      name: true,
      locations: {
        where: { isActive: true },
        orderBy: { isPrimary: "desc" },
        select: {
          id: true,
          label: true,
          latitude: true,
          longitude: true,
          radiusMeters: true,
        },
      },
    },
    orderBy: { name: "asc" },
  });
  const registeredLocations = registeredRptras.flatMap((rptra) =>
    rptra.locations.map((location) => ({
      ...location,
      rptraId: rptra.id,
      rptraName: rptra.name,
    }))
  );

  const scheduleDate = new Date(`${dateParam}T12:00:00Z`);
  const dayOfWeek = getWibDayOfWeek(scheduleDate);
  const isWeekend = dayOfWeek === 6 || dayOfWeek === 7;
  const holiday = await prisma.holiday.findFirst({
    where: {
      date: dateParam,
      OR: [{ rptraId: employee.rptraId }, { rptraId: null }],
    },
  });
  const shift = getAttendanceShift(
    dateParam === getWibDateString() ? new Date() : scheduleDate
  );

  return NextResponse.json({
    employee: {
      id: employee.id,
      fullName: employee.fullName,
      nik: employee.nik,
      position: employee.position,
      photoUrl: employee.photoUrl,
      rptraName: employee.rptra.name,
      rptraId: employee.rptraId,
    },
    rptraLocation: rptraLocation
      ? {
          id: rptraLocation.id,
          latitude: rptraLocation.latitude,
          longitude: rptraLocation.longitude,
          radiusMeters: rptraLocation.radiusMeters,
          label: rptraLocation.label,
        }
      : null,
    registeredLocations,
    activeQr,
    shift,
    isWeekend,
    holiday: holiday
      ? { id: holiday.id, name: holiday.name, description: holiday.description }
      : null,
    requiresHolidayConfirmation: Boolean(holiday) || isWeekend,
    workSchedule: workSchedule
      ? {
          checkInStart: workSchedule.checkInStart,
          checkInDeadline: workSchedule.checkInDeadline,
          checkOutTime: workSchedule.checkOutTime,
          lateToleranceMin: workSchedule.lateToleranceMin,
          workDays: workSchedule.workDays,
        }
      : null,
    todayRecord: todayRecord
      ? {
          id: todayRecord.id,
          date: todayRecord.attendanceDate,
          status: todayRecord.status,
          shiftType: todayRecord.shiftType,
          isHoliday: todayRecord.isHoliday,
          holidayConfirmed: todayRecord.holidayConfirmed,
          hasLeaveProof: Boolean(todayRecord.leaveProofPath),
          leaveProofName: todayRecord.leaveProofName,
          isOffsite: todayRecord.isOffsite,
          hasCheckInSelfie: Boolean(todayRecord.checkInSelfiePath),
          checkInSelfieName: todayRecord.checkInSelfieName,
          hasCheckOutSelfie: Boolean(todayRecord.checkOutSelfiePath),
          checkOutSelfieName: todayRecord.checkOutSelfieName,
          checkInAt: todayRecord.checkInAt,
          checkOutAt: todayRecord.checkOutAt,
          lateMinutes: todayRecord.lateMinutes,
        }
      : null,
    recentAttendances,
    today: dateParam,
  });
}
