import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(100, parseInt(searchParams.get("limit") || "30", 10));
  const category = searchParams.get("category");
  const severity = searchParams.get("severity");
  const userId = searchParams.get("userId");
  const search = searchParams.get("search");

  const where = {
    ...(category ? { category } : {}),
    ...(severity ? { severity } : {}),
    ...(userId ? { userId } : {}),
    ...(search ? {
      OR: [
        { description: { contains: search, mode: "insensitive" } },
        { username: { contains: search, mode: "insensitive" } },
        { action: { contains: search, mode: "insensitive" } },
      ],
    } : {}),
  };

  const [logs, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true, action: true, category: true, severity: true,
        description: true, ipAddress: true, userAgent: true,
        metadata: true, createdAt: true, username: true, userId: true,
      },
    }),
    prisma.activityLog.count({ where }),
  ]);

  const categories = await prisma.activityLog.groupBy({
    by: ["category"],
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
  });

  return NextResponse.json({
    logs,
    categories: categories.map((c) => ({ category: c.category, count: c._count.id })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}
