"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  LogOut,
  AlertTriangle,
  RefreshCw,
  QrCode,
  CalendarDays,
  ArrowRight,
  Building2,
  CheckCircle2,
  TrendingUp,
  Camera,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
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

function getTodayWib() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${m.year}-${m.month}-${m.day}`;
}

function EmployeePersonalDashboard({ user }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoUploading, setPhotoUploading] = useState(false);

  useEffect(() => {
    if (!photoPreview && data?.employee?.photoUrl) {
      setPhotoPreview(data.employee.photoUrl);
    }
  }, [data, photoPreview]);

  useEffect(() => {
    fetch("/api/absensi/status")
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 rounded-2xl bg-slate-200 animate-pulse" />
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="h-28 rounded-2xl bg-slate-200 animate-pulse" />
          <div className="h-28 rounded-2xl bg-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  const todayRec = data?.todayRecord;

  const handlePhotoSelect = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const savePhoto = async () => {
    if (!photoFile || !data?.employee?.id) return;
    setPhotoUploading(true);
    try {
      const formData = new FormData();
      formData.append("photo", photoFile);
      const res = await fetch(`/api/pegawai/${data.employee.id}/photo`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || "Gagal mengunggah foto profil.");
        return;
      }
      setPhotoFile(null);
      setPhotoPreview(json.photoUrl || "");
      setData((current) => ({
        ...current,
        employee: { ...current.employee, photoUrl: json.photoUrl },
      }));
    } finally {
      setPhotoUploading(false);
    }
  };

  const removePhoto = async () => {
    if (!data?.employee?.id) return;
    setPhotoUploading(true);
    try {
      const res = await fetch(`/api/pegawai/${data.employee.id}/photo`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || "Gagal menghapus foto profil.");
        return;
      }
      setPhotoFile(null);
      setPhotoPreview("");
      setData((current) => ({
        ...current,
        employee: { ...current.employee, photoUrl: null },
      }));
    } finally {
      setPhotoUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Greeting Banner */}
      <div className="rounded-2xl bg-navy-900 text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          {photoPreview || data?.employee?.photoUrl || user.photoUrl ? (
            <img
              src={photoPreview || data?.employee?.photoUrl || user.photoUrl}
              alt={`Foto ${data?.employee?.fullName || user.fullName}`}
              className="h-16 w-16 rounded-full object-cover border-2 border-emerald-400/40 shadow-sm shrink-0"
            />
          ) : (
            <div className="h-16 w-16 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-sm font-bold border-2 border-emerald-400/30 shrink-0">
              {(data?.employee?.fullName || user.fullName || "U").slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              Portal Pegawai PJLP
            </p>
            <h2 className="mt-1.5 text-2xl font-bold">
              Selamat Datang, {data?.employee?.fullName || user.fullName}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              {data?.employee?.position || "Pegawai PJLP"} ·{" "}
              <span className="text-white font-medium">
                {data?.employee?.rptraName || user.rptraName || "RPTRA"}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15">
              <Camera className="h-4 w-4" />
              <span>Ubah Foto</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handlePhotoSelect}
              />
            </label>
            {photoFile && (
              <button
                type="button"
                onClick={savePhoto}
                disabled={photoUploading}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {photoUploading ? "Mengunggah..." : "Simpan Foto"}
              </button>
            )}
            {(photoPreview || data?.employee?.photoUrl) && (
              <button
                type="button"
                onClick={removePhoto}
                disabled={photoUploading}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-300/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/20 disabled:opacity-60"
              >
                Hapus Foto
              </button>
            )}
          </div>
          <p className="text-[10px] text-slate-400">JPG, PNG, atau WebP · Maksimal 3 MB</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/absensi"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-400 transition shadow-sm"
          >
            <QrCode className="w-4 h-4" />
            <span>Buka Halaman Absensi</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/riwayat"
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white hover:bg-white/15 transition"
          >
            <CalendarDays className="w-4 h-4" />
            <span>Riwayat Saya</span>
          </Link>
        </div>
      </div>

      {/* Today Status Cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="card p-5">
          <p className="text-xs font-semibold text-slate-500">Status Kehadiran Hari Ini</p>
          <div className="mt-3 flex items-center justify-between">
            {todayRec ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  ATTENDANCE_STATUS_META[todayRec.status]?.badgeClass ||
                  "bg-slate-100 text-slate-700"
                }`}
              >
                {ATTENDANCE_STATUS_META[todayRec.status]?.label || todayRec.status}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                Belum Absen Masuk
              </span>
            )}
            <CheckCircle2
              className={`w-6 h-6 ${todayRec?.checkInAt ? "text-emerald-500" : "text-slate-300"}`}
            />
          </div>
        </div>

        <div className="card p-5">
          <p className="text-xs font-semibold text-slate-500">Jam Absen Masuk</p>
          <p className="mt-2 text-2xl font-bold font-mono text-navy-900 tabular-nums">
            {formatShortTime(todayRec?.checkInAt)}
          </p>
          {todayRec?.lateMinutes > 0 && (
            <p className="mt-1 text-xs text-amber-600 font-medium">
              Terlambat {todayRec.lateMinutes} menit
            </p>
          )}
        </div>

        <div className="card p-5">
          <p className="text-xs font-semibold text-slate-500">Jam Absen Pulang</p>
          <p className="mt-2 text-2xl font-bold font-mono text-navy-900 tabular-nums">
            {formatShortTime(todayRec?.checkOutAt)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {todayRec?.isHoliday
              ? "Status: Hari Libur"
              : todayRec?.shiftType === "SHIFT_SIANG"
                ? "Shift Siang · Pulang 18:00 WIB"
                : todayRec?.shiftType === "SHIFT_AKHIR_PEKAN"
                  ? "Shift Akhir Pekan · Pulang 17:30 WIB"
                  : todayRec?.shiftType === "SHIFT_PAGI"
                    ? "Shift Pagi · Pulang 13:30 WIB"
                    : data?.shift
                      ? `${data.shift.label} · Pulang ${data.shift.checkOutTime} WIB`
                      : "Shift Pagi · Pulang 13:30 WIB"}
          </p>
        </div>
      </div>

      {/* Recent Personal History */}
      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-navy-900">Aktivitas Absensi Terakhir</h3>
          <Link href="/riwayat" className="text-xs font-semibold text-emerald-600 hover:underline">
            Lihat Semua
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="table-th">Tanggal</th>
                <th className="table-th">Masuk</th>
                <th className="table-th">Pulang</th>
                <th className="table-th">Status</th>
                <th className="table-th">Jarak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.recentAttendances || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-400">
                    Belum ada riwayat absensi tercatat.
                  </td>
                </tr>
              ) : (
                data.recentAttendances.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="table-td font-mono text-xs">{r.attendanceDate}</td>
                    <td className="table-td font-mono text-xs">{formatShortTime(r.checkInAt)}</td>
                    <td className="table-td font-mono text-xs">{formatShortTime(r.checkOutAt)}</td>
                    <td className="table-td">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          ATTENDANCE_STATUS_META[r.status]?.badgeClass || ""
                        }`}
                      >
                        {ATTENDANCE_STATUS_META[r.status]?.shortLabel || r.status}
                      </span>
                    </td>
                    <td className="table-td text-xs font-mono">
                      {r.checkInDistance ? `${Math.round(r.checkInDistance)} m` : "-"}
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

export default function DashboardClient({ user }) {
  if (user.role === "PEGAWAI_PJLP") {
    return <EmployeePersonalDashboard user={user} />;
  }

  return <AdminDashboard user={user} />;
}

function AdminDashboard({ user }) {
  const [rptraId, setRptraId] = useState("");
  const [date, setDate] = useState(getTodayWib);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [chartTab, setChartTab] = useState("weekly"); // daily | weekly | monthly
  const [listTab, setListTab] = useState("recent"); // recent | sudah | belum | terlambat
  const [lastUpdated, setLastUpdated] = useState("");

  const fetchDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const params = new URLSearchParams();
        if (rptraId) params.set("rptraId", rptraId);
        if (date) params.set("date", date);
        const res = await fetch(`/api/dashboard?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const json = await res.json();
          setData(json);
          setLastUpdated(
            new Intl.DateTimeFormat("en-GB", {
              timeZone: "Asia/Jakarta",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hour12: false,
            }).format(new Date()) + " WIB"
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [rptraId, date]
  );

  useEffect(() => {
    fetchDashboard(false);
    const interval = setInterval(() => fetchDashboard(true), 20000);
    return () => clearInterval(interval);
  }, [fetchDashboard]);

  const stats = data?.stats || {};

  const kpiCards = [
    {
      label: "Total Pegawai PJLP",
      value: stats.totalEmployees ?? 0,
      icon: Users,
      accent: "bg-navy-900/5 text-navy-900",
    },
    {
      label: "Hadir Hari Ini",
      value: stats.hadirCount ?? 0,
      icon: UserCheck,
      accent: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Belum Hadir",
      value: stats.belumHadirCount ?? 0,
      icon: Clock,
      accent: "bg-slate-100 text-slate-600",
    },
    {
      label: "Terlambat",
      value: stats.terlambatCount ?? 0,
      icon: AlertTriangle,
      accent: "bg-amber-50 text-amber-600",
    },
    {
      label: "Sudah Absen Pulang",
      value: stats.sudahPulangCount ?? 0,
      icon: LogOut,
      accent: "bg-teal-50 text-teal-600",
    },
    {
      label: "Belum Absen Pulang",
      value: stats.belumPulangCount ?? 0,
      icon: Clock,
      accent: "bg-sky-50 text-sky-600",
    },
    {
      label: "Tidak Hadir",
      value: stats.tidakHadirCount ?? 0,
      icon: UserX,
      accent: "bg-rose-50 text-rose-600",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Filter & Real-Time Bar */}
      <div className="card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {user.role === "SUPER_ADMIN" && (
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-400" />
              <select
                value={rptraId}
                onChange={(e) => setRptraId(e.target.value)}
                className="input-field py-2 w-auto min-w-[200px]"
              >
                <option value="">Semua Lokasi RPTRA</option>
                {(data?.rptraList || []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input-field py-2 w-auto"
          />
        </div>

        <div className="flex items-center justify-between md:justify-end gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Auto-sync 20d · Update: {lastUpdated || "-"}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchDashboard(true)}
            disabled={refreshing}
            className="btn-secondary py-2 px-3.5 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Attendance Percentage Banner + 7 KPI Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3.5">
        {kpiCards.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
              className="card p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 leading-snug">
                  {item.label}
                </span>
                <div className={`p-2 rounded-xl shrink-0 ${item.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-navy-900 tabular-nums">
                {loading ? "—" : item.value}
              </p>
            </motion.div>
          );
        })}

        {/* Percentage Highlight Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="rounded-2xl bg-navy-900 text-white p-4 flex flex-col justify-between shadow-soft"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-300">
              Persentase Hadir
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <p className="text-2xl font-bold tabular-nums text-emerald-400">
              {loading ? "—" : `${stats.attendancePercentage ?? 0}%`}
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-emerald-400 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, stats.attendancePercentage || 0)}%` }}
              />
            </div>
          </div>
        </motion.div>
      </div>

      {/* Charts Section */}
      <div className="card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Analitik Kehadiran Pegawai PJLP
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tren kehadiran harian (per jam), mingguan (7 hari), dan bulanan (30 hari)
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {[
              { id: "daily", label: "Harian" },
              { id: "weekly", label: "Mingguan" },
              { id: "monthly", label: "Bulanan" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setChartTab(t.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  chartTab === t.id
                    ? "bg-white text-navy-900 shadow-sm"
                    : "text-slate-600 hover:text-navy-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          {chartTab === "daily" && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.dailyChart || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="tepatWaktu" name="Masuk Tepat Waktu" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="terlambat" name="Terlambat" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pulang" name="Absen Pulang" fill="#1E345D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}

          {chartTab === "weekly" && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.weeklyChart || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="hadir" name="Tepat Waktu" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="terlambat" name="Terlambat" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="tidak_hadir" name="Tidak Hadir" fill="#F43F5E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}

          {chartTab === "monthly" && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.monthlyChart || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="hadir"
                  name="Tepat Waktu"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.18}
                />
                <Area
                  type="monotone"
                  dataKey="terlambat"
                  name="Terlambat"
                  stroke="#F59E0B"
                  fill="#F59E0B"
                  fillOpacity={0.18}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Employee Live Status Lists */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "recent", label: `Aktivitas Terbaru (${data?.recentAttendances?.length || 0})` },
              { id: "sudah", label: `Sudah Absen (${data?.sudahAbsenList?.length || 0})` },
              { id: "belum", label: `Belum Absen (${data?.belumAbsenList?.length || 0})` },
              { id: "terlambat", label: `Terlambat (${data?.terlambatList?.length || 0})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setListTab(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  listTab === tab.id
                    ? "bg-navy-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Link
            href="/monitoring"
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1"
          >
            <span>Monitoring Lengkap</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="table-th">Nama Pegawai</th>
                <th className="table-th">NIK</th>
                <th className="table-th">RPTRA</th>
                {listTab !== "belum" && (
                  <>
                    <th className="table-th">Jam Masuk</th>
                    <th className="table-th">Jam Pulang</th>
                    <th className="table-th">Jarak</th>
                    <th className="table-th">Status</th>
                  </>
                )}
                {listTab === "belum" && <th className="table-th">Jabatan</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(() => {
                const list =
                  listTab === "recent"
                    ? data?.recentAttendances || []
                    : listTab === "sudah"
                    ? data?.sudahAbsenList || []
                    : listTab === "terlambat"
                    ? data?.terlambatList || []
                    : data?.belumAbsenList || [];

                if (list.length === 0) {
                  return (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                        Tidak ada data pada kategori ini untuk tanggal yang dipilih.
                      </td>
                    </tr>
                  );
                }

                return list.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="table-td font-semibold text-navy-900">
                      {row.employeeName}
                      {row.isSuspicious && (
                        <span className="ml-2 inline-flex items-center rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
                          GPS Anomali
                        </span>
                      )}
                    </td>
                    <td className="table-td font-mono text-xs">{row.nik}</td>
                    <td className="table-td text-xs">{row.rptraName}</td>
                    {listTab !== "belum" ? (
                      <>
                        <td className="table-td font-mono text-xs">
                          {formatShortTime(row.checkInAt)}
                        </td>
                        <td className="table-td font-mono text-xs">
                          {formatShortTime(row.checkOutAt)}
                        </td>
                        <td className="table-td font-mono text-xs">
                          {row.checkInDistance != null
                            ? `${Math.round(row.checkInDistance)} m`
                            : "-"}
                        </td>
                        <td className="table-td">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              ATTENDANCE_STATUS_META[row.status]?.badgeClass || ""
                            }`}
                          >
                            {ATTENDANCE_STATUS_META[row.status]?.shortLabel || row.status}
                            {row.lateMinutes > 0 ? ` (+${row.lateMinutes}m)` : ""}
                          </span>
                        </td>
                      </>
                    ) : (
                      <td className="table-td text-xs text-slate-500">{row.position}</td>
                    )}
                  </tr>
                ));
              })()}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
