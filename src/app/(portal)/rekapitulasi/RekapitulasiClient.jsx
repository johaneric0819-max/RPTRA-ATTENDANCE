"use client";

import { useState, useEffect, useCallback } from "react";
import { BarChart3, Download } from "lucide-react";

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export default function RekapitulasiClient({ user }) {
  const now = new Date();
  const [type, setType] = useState("monthly");
  const [month, setMonth] = useState(String(now.getMonth() + 1).padStart(2, "0"));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [rptraId, setRptraId] = useState("");
  const [rptraList, setRptraList] = useState([]);
  const [summary, setSummary] = useState([]);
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
        setSummary(d.summary || []);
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
      <div className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="input-field py-2 w-auto"
          >
            <option value="monthly">Rekap Bulanan</option>
            <option value="yearly">Rekap Tahunan</option>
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

        {["SUPER_ADMIN", "ADMIN_RPTRA"].includes(user.role) && (
          <a href={exportUrl} className="btn-success text-xs">
            <Download className="w-4 h-4" />
            <span>EXPORT EXCEL</span>
          </a>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-emerald-600" />
          <h2 className="text-sm font-bold text-navy-900">
            Rekapitulasi Kehadiran Per Pegawai ({summary.length} Pegawai)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="table-th">No</th>
                <th className="table-th">Nama Pegawai</th>
                <th className="table-th">NIK</th>
                <th className="table-th">RPTRA</th>
                <th className="table-th text-center">Hadir</th>
                <th className="table-th text-center">Terlambat</th>
                <th className="table-th text-center">Tidak Hadir</th>
                <th className="table-th text-center">Izin/Sakit</th>
                <th className="table-th text-right">Akumulasi Telat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-sm text-slate-400">
                    Menghitung rekapitulasi...
                  </td>
                </tr>
              ) : summary.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-sm text-slate-400">
                    Belum ada data absensi pada periode ini.
                  </td>
                </tr>
              ) : (
                summary.map((row, idx) => (
                  <tr key={row.employee.id} className="hover:bg-slate-50/70">
                    <td className="table-td text-xs text-slate-500">{idx + 1}</td>
                    <td className="table-td font-semibold text-navy-900">{row.employee.fullName}</td>
                    <td className="table-td font-mono text-xs">{row.employee.nik}</td>
                    <td className="table-td text-xs">{row.rptra?.name}</td>
                    <td className="table-td text-center font-bold text-emerald-600">{row.hadir}</td>
                    <td className="table-td text-center font-bold text-amber-600">{row.terlambat}</td>
                    <td className="table-td text-center font-bold text-rose-600">{row.tidakHadir}</td>
                    <td className="table-td text-center text-xs">{row.izin + row.sakit}</td>
                    <td className="table-td text-right font-mono text-xs">
                      {row.totalMenitTerlambat} menit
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
