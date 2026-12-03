import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { getWibDateString, getWibFormattedDate } from "@/lib/timezone";
import { ATTENDANCE_STATUS_META } from "@/lib/constants";
import prisma from "@/lib/prisma";
import ExcelJS from "exceljs";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error, user } = await requireApiAuth(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const rptraIdParam = searchParams.get("rptraId");
  const monthParam = searchParams.get("month");
  const yearParam = searchParams.get("year");
  const type = searchParams.get("type") || "monthly";

  const effectiveRptraId = user.role !== "SUPER_ADMIN" ? user.rptraId : (rptraIdParam || undefined);
  const year = yearParam || getWibDateString().slice(0, 4);
  const month = monthParam || getWibDateString().slice(5, 7);

  let dateFrom, dateTo, periodLabel;
  if (type === "yearly") {
    dateFrom = `${year}-01-01`;
    dateTo = `${year}-12-31`;
    periodLabel = `Tahun ${year}`;
  } else {
    dateFrom = `${year}-${String(month).padStart(2, "0")}-01`;
    dateTo = `${year}-${String(month).padStart(2, "0")}-31`;
    const monthNames = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
    periodLabel = `${monthNames[parseInt(month) - 1]} ${year}`;
  }

  const records = await prisma.attendance.findMany({
    where: {
      attendanceDate: { gte: dateFrom, lte: dateTo },
      ...(effectiveRptraId ? { rptraId: effectiveRptraId } : {}),
    },
    select: {
      attendanceDate: true, status: true, lateMinutes: true,
      checkInAt: true, checkOutAt: true,
      checkInDistance: true, checkOutDistance: true,
      notes: true, isCorrected: true,
      employee: { select: { fullName: true, nik: true, position: true } },
      rptra: { select: { name: true } },
    },
    orderBy: [{ employee: { fullName: "asc" } }, { attendanceDate: "asc" }],
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Absensi Digital PJLP RPTRA";
  workbook.created = new Date();

  const ws = workbook.addWorksheet("Rekapitulasi Absensi", {
    pageSetup: { fitToPage: true, fitToWidth: 1 },
  });

  // Header area
  ws.mergeCells("A1:J1");
  ws.getCell("A1").value = "REKAPITULASI ABSENSI PEGAWAI PJLP RPTRA";
  ws.getCell("A1").font = { name: "Calibri", bold: true, size: 14, color: { argb: "FFFFFFFF" } };
  ws.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B1528" } };
  ws.getCell("A1").alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 30;

  ws.mergeCells("A2:J2");
  ws.getCell("A2").value = `Dinas Pemberdayaan Perlindungan Anak dan Pengendalian Penduduk (DPPAPP) Provinsi DKI Jakarta`;
  ws.getCell("A2").font = { name: "Calibri", bold: false, size: 11 };
  ws.getCell("A2").alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 20;

  ws.mergeCells("A3:E3");
  ws.getCell("A3").value = `Periode: ${periodLabel}`;
  ws.getCell("A3").font = { name: "Calibri", bold: true, size: 11 };
  ws.getRow(3).height = 18;

  ws.mergeCells("F3:J3");
  ws.getCell("F3").value = `Tanggal Cetak: ${getWibFormattedDate(new Date())}`;
  ws.getCell("F3").font = { name: "Calibri", size: 10 };
  ws.getCell("F3").alignment = { horizontal: "right" };

  ws.addRow([]);

  // Table header
  const headers = ["No", "Nama Pegawai", "NIK", "RPTRA", "Tanggal", "Jam Masuk", "Jam Pulang", "Status Kehadiran", "Jarak GPS (m)", "Keterangan"];
  const headerRow = ws.addRow(headers);
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.font = { name: "Calibri", bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E345D" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
  });

  // Data rows
  const toTimeStr = (dt) => {
    if (!dt) return "-";
    return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date(dt)) + " WIB";
  };

  records.forEach((r, i) => {
    const statusMeta = ATTENDANCE_STATUS_META[r.status] || {};
    const row = ws.addRow([
      i + 1,
      r.employee.fullName,
      r.employee.nik,
      r.rptra.name,
      r.attendanceDate,
      toTimeStr(r.checkInAt),
      toTimeStr(r.checkOutAt),
      statusMeta.label || r.status,
      r.checkInDistance ? Math.round(r.checkInDistance) : "-",
      r.notes || (r.isCorrected ? "Dikoreksi Admin" : ""),
    ]);
    row.height = 18;

    // Zebra stripes
    const bgColor = i % 2 === 0 ? "FFFAFAFA" : "FFFFFFFF";
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: "Calibri", size: 10 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgColor } };
      cell.alignment = { vertical: "middle", wrapText: false };
      cell.border = { top: { style: "hair" }, bottom: { style: "hair" }, left: { style: "thin" }, right: { style: "thin" } };
    });

    // Status color
    const statusCell = row.getCell(8);
    if (r.status === "HADIR") statusCell.font = { ...statusCell.font, color: { argb: "FF059669" } };
    else if (r.status === "TERLAMBAT") statusCell.font = { ...statusCell.font, color: { argb: "FFD97706" } };
    else if (r.status === "TIDAK_HADIR") statusCell.font = { ...statusCell.font, color: { argb: "FFE11D48" } };
  });

  // Summary row
  const sumRow = ws.addRow(["", "TOTAL KEHADIRAN", "", "", "", "", "", "", "", ""]);
  ws.mergeCells(`B${sumRow.number}:J${sumRow.number}`);
  const hadir = records.filter((r) => ["HADIR", "TERLAMBAT"].includes(r.status)).length;
  const terlambat = records.filter((r) => r.status === "TERLAMBAT").length;
  const tidakHadir = records.filter((r) => r.status === "TIDAK_HADIR").length;
  sumRow.getCell(2).value = `Hadir: ${hadir} | Terlambat: ${terlambat} | Tidak Hadir: ${tidakHadir} | Total: ${records.length}`;
  sumRow.font = { name: "Calibri", bold: true };
  sumRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };

  // Column widths
  ws.columns = [
    { width: 5 }, { width: 28 }, { width: 18 }, { width: 20 },
    { width: 13 }, { width: 14 }, { width: 14 }, { width: 20 }, { width: 12 }, { width: 25 },
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  const filename = `rekap-absensi-pjlp-${periodLabel.replace(/\s+/g, "-").toLowerCase()}.xlsx`;

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
