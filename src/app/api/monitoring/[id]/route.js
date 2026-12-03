import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { error, user } = await requireApiAuth([
    "SUPER_ADMIN",
    "ADMIN_RPTRA",
    "KOORDINATOR_PJLP",
  ]);
  if (error) return error;

  const { id } = await params;
  const attendance = await prisma.attendance.findUnique({
    where: { id },
    include: {
      employee: {
        select: {
          id: true,
          fullName: true,
          nik: true,
          phone: true,
          position: true,
          photoUrl: true,
        },
      },
      rptra: {
        include: {
          locations: { where: { isPrimary: true, isActive: true }, take: 1 },
        },
      },
      punches: { orderBy: { punchedAt: "asc" } },
      corrections: {
        orderBy: { createdAt: "desc" },
        include: {
          requestedBy: { select: { username: true } },
          approvedBy: { select: { username: true } },
        },
      },
      notifications: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!attendance) {
    return NextResponse.json({ error: "Data absensi tidak ditemukan." }, { status: 404 });
  }

  if (user.role !== "SUPER_ADMIN" && attendance.rptraId !== user.rptraId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const {
    leaveProofPath,
    checkInSelfiePath,
    checkOutSelfiePath,
    ...attendanceData
  } = attendance;
  return NextResponse.json({
    attendance: {
      ...attendanceData,
      hasLeaveProof: Boolean(leaveProofPath),
      hasCheckInSelfie: Boolean(checkInSelfiePath),
      hasCheckOutSelfie: Boolean(checkOutSelfiePath),
    },
  });
}

export async function DELETE(request, { params }) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await params;
  const attendance = await prisma.attendance.findUnique({
    where: { id },
    include: {
      employee: { select: { id: true, fullName: true, nik: true } },
      rptra: { select: { id: true, name: true } },
    },
  });
  if (!attendance) {
    return NextResponse.json({ error: "Data absensi tidak ditemukan." }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.qRCodeUsage.deleteMany({
      where: {
        employeeId: attendance.employeeId,
        attendanceDate: attendance.attendanceDate,
      },
    });
    await tx.attendance.delete({ where: { id } });
  });

  const meta = getClientMeta(request);
  await logActivity({
    userId: user.id,
    username: user.username,
    action: "ABSENSI_DELETED",
    category: "ABSENSI",
    severity: "WARNING",
    description: `Data absensi dihapus: ${attendance.employee?.fullName || "Pegawai"} (${attendance.attendanceDate})`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: {
      attendanceId: id,
      employeeId: attendance.employeeId,
      employeeName: attendance.employee?.fullName,
      nik: attendance.employee?.nik,
      rptraId: attendance.rptraId,
      rptraName: attendance.rptra?.name,
      attendanceDate: attendance.attendanceDate,
    },
  });

  return NextResponse.json({ success: true });
}
