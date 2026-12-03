"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  Loader2,
  Upload,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_WORKDAYS = 365;

function getTodayWib() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function formatDate(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    dateStyle: "long",
  }).format(new Date(`${value}T12:00:00.000Z`));
}

export default function CutiClient({ user }) {
  const { showToast } = useToast();
  const [startDate, setStartDate] = useState(getTodayWib);
  const [workdays, setWorkdays] = useState("1");
  const [proof, setProof] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [records, setRecords] = useState([]);
  const [result, setResult] = useState(null);

  const loadRecords = useCallback(async () => {
    try {
      const response = await fetch("/api/absensi/cuti", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal memuat riwayat cuti.");
      setRecords(data.records);
      setLoadError("");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecords().catch((err) => {
      setLoadError(err.message || "Gagal memuat riwayat cuti.");
      showToast({ type: "error", title: "Riwayat Cuti Tidak Tersedia", message: err.message });
    });
  }, [loadRecords, showToast]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!proof) {
      showToast({ type: "error", title: "Surat Cuti Belum Dipilih", message: "Unggah surat cuti sebagai bukti." });
      return;
    }

    setSubmitting(true);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("startDate", startDate);
      formData.append("workdays", workdays);
      formData.append("proof", proof);

      const response = await fetch("/api/absensi/cuti", { method: "POST", body: formData });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Pengajuan cuti gagal dicatat.");

      setResult({
        startDate: data.attendance.startDate,
        endDate: data.attendance.endDate,
        count: data.attendance.count,
      });
      setProof(null);
      showToast({ type: "success", title: "Cuti Berhasil Dicatat", message: data.message });

      try {
        await loadRecords();
      } catch (err) {
        showToast({
          type: "error",
          title: "Riwayat Belum Diperbarui",
          message: `Pengajuan cuti sudah tersimpan. ${err.message || "Muat ulang halaman untuk memperbarui riwayat."}`,
        });
      }
    } catch (err) {
      showToast({ type: "error", title: "Pengajuan Cuti Gagal", message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const parsedWorkdays = Number(workdays);
  const formValid =
    startDate >= getTodayWib() &&
    /^\d+$/.test(workdays) &&
    parsedWorkdays >= 1 &&
    parsedWorkdays <= MAX_WORKDAYS &&
    Boolean(proof);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="overflow-hidden rounded-2xl bg-navy-900 text-white shadow-card">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/25 bg-emerald-400/15 text-emerald-300">
              <CalendarDays className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-300">Menu Khusus</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight">Pengajuan Cuti</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
                Tentukan tanggal mulai dan jumlah hari kerja, lalu unggah surat cuti. Sabtu, Minggu, dan tanggal libur terdaftar tidak dihitung.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 sm:text-right">
            <p className="text-xs text-slate-400">Pegawai</p>
            <p className="mt-1 text-sm font-semibold text-white">{user.fullName}</p>
            <p className="mt-0.5 text-xs text-slate-400">{user.username}</p>
          </div>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="card space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="text-base font-bold text-navy-900">Rincian Cuti</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Status CUTI akan langsung dicatat pada setiap hari kerja yang dihitung. Tidak perlu konfirmasi terpisah.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Tanggal Mulai</span>
            <input
              type="date"
              min={getTodayWib()}
              required
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Jumlah Hari Kerja</span>
            <div className="relative">
              <input
                type="number"
                min="1"
                max={MAX_WORKDAYS}
                step="1"
                required
                value={workdays}
                onChange={(event) => setWorkdays(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 pr-16 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">hari kerja</span>
            </div>
          </label>
        </div>

        <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-4">
          <div className="flex items-start gap-2.5 text-xs leading-5 text-sky-900">
            <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
            <p>Penghitungan dimulai dari tanggal mulai. Hari Sabtu, Minggu, dan tanggal libur yang terdaftar untuk lokasi kerja akan dilewati; tanggal akhir ditentukan otomatis.</p>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 transition hover:border-emerald-400 hover:bg-emerald-50/30">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Upload className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-800">
              {proof?.name || "Unggah surat cuti"}
            </span>
            <span className="mt-1 block text-xs text-slate-500">PDF, JPG, atau PNG · Maksimal 5 MB</span>
          </span>
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0] || null;
              if (file && file.size > MAX_FILE_SIZE) {
                showToast({ type: "error", title: "File Terlalu Besar", message: "Ukuran surat cuti maksimal 5 MB." });
                event.target.value = "";
                return;
              }
              setProof(file);
              setResult(null);
            }}
          />
        </label>

        <button
          type="submit"
          disabled={!formValid || submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
          {submitting ? "Mencatat Cuti..." : "Ajukan Cuti"}
        </button>
      </form>

      {result && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-bold">Cuti Berhasil Dicatat</p>
              <p className="mt-1 text-xs leading-5">
                {result.count} hari kerja: {formatDate(result.startDate)} sampai {formatDate(result.endDate)}.
              </p>
            </div>
          </div>
        </section>
      )}

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-navy-900">Riwayat Cuti</h2>
            <p className="mt-1 text-xs text-slate-500">Maksimal 120 catatan terbaru</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{records.length} hari</span>
        </div>
        {loading ? (
          <p className="p-6 text-center text-sm text-slate-400">Memuat riwayat cuti...</p>
        ) : loadError ? (
          <div className="flex items-start gap-2.5 p-5 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        ) : records.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-400">Belum ada riwayat cuti.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {records.map((record) => (
              <div key={record.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-navy-900">{formatDate(record.attendanceDate)}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{record.leaveProofName || "Surat cuti"}</p>
                </div>
                {record.leaveProofName ? (
                  <a
                    href={`/api/absensi/cuti/bukti/${record.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 transition hover:bg-sky-100"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Lihat Surat
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">Tanpa bukti unggahan</span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
