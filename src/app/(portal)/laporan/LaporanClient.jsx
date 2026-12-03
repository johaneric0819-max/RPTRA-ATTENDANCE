"use client";

import { useState, useEffect, useCallback } from "react";
import { FileSpreadsheet, Download } from "lucide-react";
import { ATTENDANCE_STATUS_META } from "@/lib/constants";

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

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

export default function LaporanClient({ user }) {
  const now = new Date();
  const [type, setType] = useState("monthly");
  const [month, setMonth] = useState(String(now.getMonth() + 1).padStart(2, "0"));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [rptraId, setRptraId] = useState("");
  const [rptraList, setRptraList] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ type, month, year });
      if (rptraId) params.set("rptraId", rptraId);
      const [recRes, rRes] = await Promise.all([
        fetch(`/api/rekapitulasi?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/rptra", { cache: "no-store" }),
      ]);
      if (recRes.ok) {
        const d = await recRes.json();
        setRecords(d.records || []);
      }
      if (rRes.ok) {
        const rd = await rRes.json();
        setRptraList(rd.rptraList || []);
      }
    } finally {
      setLoading(false);
    }
  }, [type, month, year, rptraId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const exportUrl = `/api/laporan/excel?type=${type}&month=${month}&year=${year}${
    rptraId ? `&rptraId=${rptraId}` : ""
  }`;

  return (
    <div className="space-y-6">
      <div className="card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-navy-900">Export Laporan Absensi Excel</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh laporan resmi berformat ExcelJS lengkap dengan kop instansi, ringkasan, dan
              filter periode.
            </p>
          </div>
        </div>

        <a href={exportUrl} className="btn-success justify-center text-xs py-3 px-6">
          <Download className="w-4 h-4" />
          <span>EXPORT EXCEL (.XLSX)</span>
        </a>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap items-center gap-3">
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="input-field py-2 w-auto"
        >
          <option value="monthly">Laporan Bulanan</option>
          <option value="yearly">Laporan Tahunan</option>
        </select>

        {type === "monthly" && (
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="input-field py-2 w-auto"
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={String(i + 1).padStart(2, "0")}>
                {m}
              </option>
            ))}
          </select>
        )}

        <select
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className="input-field py-2 w-auto"
        >
          {[2024, 2025, 2026, 2027].map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>

        {user.role === "SUPER_ADMIN" && (
          <select
            value={rptraId}
            onChange={(e) => setRptraId(e.target.value)}
            className="input-field py-2 w-auto"
          >
            <option value="">Semua RPTRA</option>
            {rptraList.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Preview Table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-navy-900">
            Pratinjau Baris Laporan ({records.length} Baris)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="table-th">No</th>
                <th className="table-th">Nama Pegawai</th>
                <th className="table-th">NIK</th>
                <th className="table-th">RPTRA</th>
                <th className="table-th">Tanggal</th>
                <th className="table-th">Jam Masuk</th>
                <th className="table-th">Jam Pulang</th>
                <th className="table-th">Status</th>
                <th className="table-th">Jarak GPS</th>
                <th className="table-th">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-sm text-slate-400">
                    Memuat pratinjau laporan...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-sm text-slate-400">
                    Tidak ada data pada periode terpilih.
                  </td>
                </tr>
              ) : (
                records.slice(0, 50).map((r, i) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="table-td text-xs text-slate-500">{i + 1}</td>
                    <td className="table-td font-semibold text-navy-900">{r.employee?.fullName}</td>
                    <td className="table-td font-mono text-xs">{r.employee?.nik}</td>
                    <td className="table-td text-xs">{r.rptra?.name}</td>
                    <td className="table-td font-mono text-xs">{r.attendanceDate}</td>
                    <td className="table-td font-mono text-xs">{formatShortTime(r.checkInAt)}</td>
                    <td className="table-td font-mono text-xs">{formatShortTime(r.checkOutAt)}</td>
                    <td className="table-td">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          ATTENDANCE_STATUS_META[r.status]?.badgeClass || ""
                        }`}
                      >
                        {ATTENDANCE_STATUS_META[r.status]?.shortLabel || r.status}
                      </span>
                    </td>
                    <td className="table-td font-mono text-xs">
                      {r.checkInDistance ? `${Math.round(r.checkInDistance)} m` : "-"}
                    </td>
                    <td className="table-td text-xs text-slate-500">
                      {r.notes || (r.isCorrected ? "Dikoreksi Admin" : "-")}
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
