import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

export async function POST(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const meta = getClientMeta(request);
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format tidak valid." }, { status: 400 });
  }

  const { date, name, description, isNational = true, rptraId = null } = body;
  if (!date || !name) {
    return NextResponse.json({ error: "Tanggal dan nama hari libur wajib diisi." }, { status: 400 });
  }

  const holiday = await prisma.holiday.create({
    data: {
      date,
      name: String(name).trim(),
      description: description || null,
      isNational: Boolean(isNational),
      rptraId: rptraId || null,
    },
  });

  await logActivity({
    userId: user.id,
    username: user.username,
    action: "HOLIDAY_CREATED",
    category: "SYSTEM",
    severity: "INFO",
    description: `Hari libur ditambahkan: ${name} (${date})`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ success: true, holiday }, { status: 201 });
}

export async function DELETE(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID wajib diisi." }, { status: 400 });

  await prisma.holiday.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
