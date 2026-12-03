import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(50, parseInt(searchParams.get("limit") || "20", 10));
  const statusParam = searchParams.get("status");

  const where = statusParam ? { status: statusParam } : {};
  const [notifications, total] = await Promise.all([
    prisma.telegramNotification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true, type: true, chatId: true, status: true, attempts: true,
        lastError: true, sentAt: true, createdAt: true, messageText: true,
        attendance: { select: { attendanceDate: true, employee: { select: { fullName: true } } } },
      },
    }),
    prisma.telegramNotification.count({ where }),
  ]);

  return NextResponse.json({ notifications, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}
