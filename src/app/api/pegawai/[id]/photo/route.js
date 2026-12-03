import { NextResponse } from "next/server";
import { mkdir, writeFile, unlink } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import prisma from "@/lib/prisma";
import { requireApiAuth, getClientMeta } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

export const dynamic = "force-dynamic";

const MAX_PHOTO_SIZE = 3 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function getUploadDirectory() {
  return path.join(process.cwd(), "public", "uploads", "pegawai");
}

async function authorizeEmployeePhoto(user, employeeId) {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, userId: true, rptraId: true, fullName: true, photoUrl: true },
  });
  if (!employee) return { employee: null, error: NextResponse.json({ error: "Pegawai tidak ditemukan." }, { status: 404 }) };

  const canManage =
    ["SUPER_ADMIN", "ADMIN_RPTRA"].includes(user.role) ||
    (user.role === "PEGAWAI_PJLP" && user.employeeId === employee.id);
  if (!canManage) return { employee: null, error: NextResponse.json({ error: "Akses ditolak." }, { status: 403 }) };
  if (user.role === "ADMIN_RPTRA" && employee.rptraId !== user.rptraId) {
    return { employee: null, error: NextResponse.json({ error: "Akses ditolak." }, { status: 403 }) };
  }
  return { employee, error: null };
}

export async function POST(request, { params }) {
  const { error, user } = await requireApiAuth([
    "SUPER_ADMIN",
    "ADMIN_RPTRA",
    "PEGAWAI_PJLP",
  ]);
  if (error) return error;

  const { id } = await params;
  const authorized = await authorizeEmployeePhoto(user, id);
  if (authorized.error) return authorized.error;

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Data foto tidak valid." }, { status: 400 });
  }

  const file = formData.get("photo");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Pilih file foto terlebih dahulu." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Format foto harus JPG, PNG, atau WebP." }, { status: 400 });
  }
  if (file.size > MAX_PHOTO_SIZE) {
    return NextResponse.json({ error: "Ukuran foto maksimal 3 MB." }, { status: 400 });
  }

  const extension =
    file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const filename = `${authorized.employee.id}-${randomUUID()}.${extension}`;
  const uploadDirectory = getUploadDirectory();
  await mkdir(uploadDirectory, { recursive: true });
  await writeFile(path.join(uploadDirectory, filename), Buffer.from(await file.arrayBuffer()));

  const photoUrl = `/uploads/pegawai/${filename}`;
  await prisma.employee.update({
    where: { id: authorized.employee.id },
    data: { photoUrl },
  });

  if (authorized.employee.photoUrl?.startsWith("/uploads/pegawai/")) {
    const oldPath = path.join(process.cwd(), "public", authorized.employee.photoUrl);
    await unlink(oldPath).catch(() => {});
  }

  const meta = getClientMeta(request);
  await logActivity({
    userId: user.id,
    username: user.username,
    action: "EMPLOYEE_PHOTO_UPDATED",
    category: "DATA_PEGAWAI",
    severity: "INFO",
    description: `Foto profil diperbarui: ${authorized.employee.fullName}`,
    ipAddress: meta.ipAddress,
    metadata: { employeeId: authorized.employee.id, photoUrl },
  });

  return NextResponse.json({ success: true, photoUrl });
}

export async function DELETE(request, { params }) {
  const { error, user } = await requireApiAuth([
    "SUPER_ADMIN",
    "ADMIN_RPTRA",
    "PEGAWAI_PJLP",
  ]);
  if (error) return error;

  const { id } = await params;
  const authorized = await authorizeEmployeePhoto(user, id);
  if (authorized.error) return authorized.error;

  await prisma.employee.update({
    where: { id: authorized.employee.id },
    data: { photoUrl: null },
  });

  if (authorized.employee.photoUrl?.startsWith("/uploads/pegawai/")) {
    const oldPath = path.join(process.cwd(), "public", authorized.employee.photoUrl);
    await unlink(oldPath).catch(() => {});
  }

  const meta = getClientMeta(request);
  await logActivity({
    userId: user.id,
    username: user.username,
    action: "EMPLOYEE_PHOTO_REMOVED",
    category: "DATA_PEGAWAI",
    severity: "INFO",
    description: `Foto profil dihapus: ${authorized.employee.fullName}`,
    ipAddress: meta.ipAddress,
    metadata: { employeeId: authorized.employee.id },
  });

  return NextResponse.json({ success: true, photoUrl: null });
}
