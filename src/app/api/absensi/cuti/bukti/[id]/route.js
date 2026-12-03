import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

const PROOF_DIRECTORY = path.join(process.cwd(), "private", "leave-proofs");
const SAFE_FILENAME = /^[0-9a-f-]+\.(pdf|jpg|png)$/i;

export async function GET(request, { params }) {
  const { error, user } = await requireApiAuth([
    "PEGAWAI_PJLP",
    "ADMIN_RPTRA",
    "KOORDINATOR_PJLP",
    "SUPER_ADMIN",
  ]);
  if (error) return error;

  const { id } = await params;
  const attendance = await prisma.attendance.findUnique({
    where: { id },
    select: {
      employeeId: true,
      rptraId: true,
      leaveProofPath: true,
      leaveProofMimeType: true,
      leaveProofName: true,
    },
  });
  if (!attendance?.leaveProofPath) {
    return NextResponse.json({ error: "Bukti surat cuti tidak ditemukan." }, { status: 404 });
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

  if (!SAFE_FILENAME.test(attendance.leaveProofPath)) {
    return NextResponse.json({ error: "Berkas bukti cuti tidak valid." }, { status: 500 });
  }

  let contents;
  try {
    contents = await readFile(path.join(PROOF_DIRECTORY, attendance.leaveProofPath));
  } catch (err) {
    if (err?.code === "ENOENT") {
      return NextResponse.json({ error: "Berkas bukti cuti tidak tersedia." }, { status: 404 });
    }
    throw err;
  }

  const filename = encodeURIComponent(attendance.leaveProofName || "surat-cuti");
  return new NextResponse(contents, {
    headers: {
      "Content-Type": attendance.leaveProofMimeType || "application/octet-stream",
      "Content-Disposition": `inline; filename*=UTF-8''${filename}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
