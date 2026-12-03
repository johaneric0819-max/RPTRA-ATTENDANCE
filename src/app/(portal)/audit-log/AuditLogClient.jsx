"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, History, RefreshCw } from "lucide-react";

export default function AuditLogClient() {
  const [logs, setLogs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [severity, setSeverity] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "30" });
      if (search) params.set("search", search);
      if (category) params.set("category", category);
      if (severity) params.set("severity", severity);

      const res = await fetch(`/api/audit-log?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setLogs(d.logs || []);
        setCategories(d.categories || []);
        setPagination(d.pagination || { total: 0, totalPages: 1 });
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, category, severity]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari aktivitas, username, deskripsi..."
              className="input-field pl-10 py-2"
            />
          </div>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="input-field py-2 w-auto"
          >
            <option value="">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.category} value={c.category}>
                {c.category} ({c.count})
              </option>
            ))}
          </select>

          <select
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
            className="input-field py-2 w-auto"
          >
            <option value="">Semua Tingkat</option>
            <option value="INFO">INFO</option>
            <option value="WARNING">WARNING</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
        </div>

        <button type="button" onClick={loadData} className="btn-secondary py-2 text-xs">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <History className="w-4 h-4 text-emerald-600" />
          <h2 className="text-sm font-bold text-navy-900">
            Log Keamanan & Aktivitas Sistem ({pagination.total})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="table-th">Waktu (WIB)</th>
                <th className="table-th">Pengguna</th>
                <th className="table-th">Kategori</th>
                <th className="table-th">Aksi</th>
                <th className="table-th">Deskripsi</th>
                <th className="table-th">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-slate-400">
                    Memuat audit log...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-slate-400">
                    Belum ada log aktivitas.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="table-td font-mono text-xs whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString("id-ID", {
                        timeZone: "Asia/Jakarta",
                      })}
                    </td>
                    <td className="table-td font-mono text-xs font-semibold">
                      {log.username || "system"}
                    </td>
                    <td className="table-td text-xs">{log.category}</td>
                    <td className="table-td">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold border ${
                          log.severity === "WARNING"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : log.severity === "CRITICAL"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="table-td text-xs text-slate-700 max-w-md">{log.description}</td>
                    <td className="table-td font-mono text-xs text-slate-500">
                      {log.ipAddress || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Halaman {page} dari {pagination.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
