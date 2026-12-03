import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

const SELFIE_DIRECTORY = path.join(process.cwd(), "private", "offsite-selfies");
const SAFE_FILENAME = /^[0-9a-f-]+-check_(in|out)-[0-9a-f-]+\.jpg$/i;

export async function GET(request, { params }) {
  const { error, user } = await requireApiAuth([
    "PEGAWAI_PJLP",
    "ADMIN_RPTRA",
    "KOORDINATOR_PJLP",
    "SUPER_ADMIN",
  ]);
  if (error) return error;

  const { id } = await params;
  const punchType = new URL(request.url).searchParams.get("type");
  if (!["CHECK_IN", "CHECK_OUT"].includes(punchType)) {
    return NextResponse.json({ error: "Jenis selfie tidak valid." }, { status: 400 });
  }

  const attendance = await prisma.attendance.findUnique({
    where: { id },
    select: {
      employeeId: true,
      rptraId: true,
      checkInSelfiePath: true,
      checkInSelfieName: true,
      checkOutSelfiePath: true,
      checkOutSelfieName: true,
    },
  });
  if (!attendance) {
    return NextResponse.json({ error: "Data absensi tidak ditemukan." }, { status: 404 });
  }
  if (user.role === "PEGAWAI_PJLP" && user.employeeId !== attendance.employeeId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  if (
    ["ADMIN_RPTRA", "KOORDINATOR_PJLP"].includes(user.role) &&
    attendance.rptraId !== user.rptraId
  ) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const selfiePath = punchType === "CHECK_IN"
    ? attendance.checkInSelfiePath
    : attendance.checkOutSelfiePath;
  const selfieName = punchType === "CHECK_IN"
    ? attendance.checkInSelfieName
    : attendance.checkOutSelfieName;
  if (!selfiePath) {
    return NextResponse.json({ error: "Bukti selfie dinas luar tidak ditemukan." }, { status: 404 });
  }
  if (!SAFE_FILENAME.test(selfiePath)) {
    return NextResponse.json({ error: "Berkas selfie tidak valid." }, { status: 500 });
  }

  let contents;
  try {
    contents = await readFile(path.join(SELFIE_DIRECTORY, selfiePath));
  } catch (err) {
    if (err?.code === "ENOENT") {
      return NextResponse.json({ error: "Berkas selfie tidak tersedia." }, { status: 404 });
    }
    throw err;
  }

  const filename = encodeURIComponent(selfieName || "selfie-dinas-luar.jpg");
  return new NextResponse(contents, {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": `inline; filename*=UTF-8''${filename}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
