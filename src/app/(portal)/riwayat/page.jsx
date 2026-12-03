"use client";

import { useState, useEffect, useCallback } from "react";
import { CalendarDays, Clock, MapPin, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { ATTENDANCE_STATUS_META } from "@/lib/constants";

function formatShortTime(dt) {
  if (!dt) return "-";
  return (
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(dt)) + " WIB"
  );
}

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export default function RiwayatAbsensiPage() {
  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1).padStart(2, "0"));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/absensi/riwayat?month=${month}&year=${year}&page=${page}&limit=31`,
        { cache: "no-store" }
      );
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [month, year, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const records = data?.records || [];
  const summary = data?.summary || {};
  const recordByDate = Object.fromEntries(records.map((r) => [r.attendanceDate, r]));

  // Build calendar days grid
  const numYear = parseInt(year, 10);
  const numMonth = parseInt(month, 10);
  const daysInMonth = new Date(numYear, numMonth, 0).getDate();
  const firstWeekday = (new Date(numYear, numMonth - 1, 1).getDay() + 6) % 7; // Mon=0..Sun=6

  const calendarCells = [];
  for (let i = 0; i < firstWeekday; i++) calendarCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = `${year}-${month}-${String(d).padStart(2, "0")}`;
    calendarCells.push({ day: d, dateKey, record: recordByDate[dateKey] || null });
  }

  return (
    <div className="space-y-6">
      {/* Filter Header */}
      <div className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="w-5 h-5 text-emerald-600" />
          <div>
            <h2 className="text-sm font-bold text-navy-900">Riwayat & Kalender Kehadiran</h2>
            <p className="text-xs text-slate-500">Rekap pribadi pegawai (zona waktu WIB)</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setPage(1);
            }}
            className="input-field py-2 w-auto"
          >
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={String(i + 1).padStart(2, "0")}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            className="input-field py-2 w-auto"
          >
            {[2024, 2025, 2026, 2027].map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary KPI */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Hari Hadir</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-navy-900">{summary.totalHadir ?? 0}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Terlambat</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600">{summary.totalTerlambat ?? 0}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Ketidakhadiran</span>
            <XCircle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600">{summary.totalTidakHadir ?? 0}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Akumulasi Terlambat</span>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-navy-900">
            {summary.totalMenitTerlambat ?? 0}{" "}
            <span className="text-xs font-normal text-slate-500">menit</span>
          </p>
        </div>
      </div>

      {/* Monthly Calendar */}
      <div className="card p-5">
        <h3 className="text-sm font-bold text-navy-900 mb-4">
          Kalender Kehadiran — {MONTH_NAMES[numMonth - 1]} {year}
        </h3>
        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500 mb-2">
          {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} className="h-14 rounded-xl bg-slate-50/50" />;
            const st = cell.record?.status;
            const bg =
              st === "HADIR"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : st === "TERLAMBAT"
                ? "bg-amber-50 border-amber-200 text-amber-800"
                : st === "TIDAK_HADIR"
                ? "bg-rose-50 border-rose-200 text-rose-800"
                : st
                ? "bg-sky-50 border-sky-200 text-sky-800"
                : "bg-white border-slate-100 text-slate-600";

            return (
              <div
                key={cell.dateKey}
                className={`h-14 rounded-xl border p-1.5 flex flex-col justify-between text-left ${bg}`}
              >
                <span className="text-xs font-bold">{cell.day}</span>
                {cell.record && (
                  <span className="text-[10px] font-semibold truncate">
                    {ATTENDANCE_STATUS_META[st]?.shortLabel || st}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Detail Table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-navy-900">Detail Riwayat Absensi</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="table-th">Tanggal</th>
                <th className="table-th">RPTRA</th>
                <th className="table-th">Jam Masuk</th>
                <th className="table-th">Jam Pulang</th>
                <th className="table-th">Status</th>
                <th className="table-th">Lokasi & Jarak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-slate-400">
                    Memuat riwayat...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-slate-400">
                    Tidak ada catatan absensi pada bulan ini.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="table-td font-mono text-xs font-semibold">{r.attendanceDate}</td>
                    <td className="table-td text-xs">{r.rptra?.name}</td>
                    <td className="table-td font-mono text-xs">{formatShortTime(r.checkInAt)}</td>
                    <td className="table-td font-mono text-xs">{formatShortTime(r.checkOutAt)}</td>
                    <td className="table-td">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          ATTENDANCE_STATUS_META[r.status]?.badgeClass || ""
                        }`}
                      >
                        {ATTENDANCE_STATUS_META[r.status]?.shortLabel || r.status}
                        {r.lateMinutes > 0 ? ` (+${r.lateMinutes}m)` : ""}
                      </span>
                    </td>
                    <td className="table-td text-xs text-slate-600">
                      {r.checkInLat ? (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                          {Math.round(r.checkInDistance || 0)}m ({r.checkInLat.toFixed(4)},{" "}
                          {r.checkInLng.toFixed(4)})
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
