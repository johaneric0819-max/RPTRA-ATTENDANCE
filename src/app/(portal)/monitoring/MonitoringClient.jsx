"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Search,
  Eye,
  AlertTriangle,
  CheckCircle2,
  X,
  Edit3,
  Trash2,
  Clock,
  MapPin,
  FileText,
  Camera,
} from "lucide-react";
import { ATTENDANCE_STATUS_META, LOCATION_STATUS_META } from "@/lib/constants";
import MapPreview from "@/components/MapPreview";
import { useToast } from "@/components/ToastProvider";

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

export default function MonitoringClient({ user }) {
  const { showToast } = useToast();
  const canCorrect = ["SUPER_ADMIN", "ADMIN_RPTRA"].includes(user.role);

  const [records, setRecords] = useState([]);
  const [rptraList, setRptraList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Filters
  const [search, setSearch] = useState("");
  const [rptraId, setRptraId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [status, setStatus] = useState("");
  const [onlyLate, setOnlyLate] = useState(false);

  // Detail & Correction Modal
  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showCorrectForm, setShowCorrectForm] = useState(false);
  const [correctionForm, setCorrectionForm] = useState({
    newStatus: "HADIR",
    newCheckInTime: "07:45",
    newCheckOutTime: "16:00",
    reason: "",
  });
  const [savingCorrection, setSavingCorrection] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const canDelete = user.role === "SUPER_ADMIN";

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search) params.set("search", search);
      if (rptraId) params.set("rptraId", rptraId);
      if (dateFrom) {
        params.set("dateFrom", dateFrom);
        params.set("dateTo", dateFrom);
      } else if (month && year) {
        params.set("month", month);
        params.set("year", year);
      } else if (year) {
        params.set("year", year);
      }
      if (status) params.set("status", status);
      if (onlyLate) params.set("terlambat", "1");

      const [monRes, rRes] = await Promise.all([
        fetch(`/api/monitoring?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/rptra", { cache: "no-store" }),
      ]);
      if (monRes.ok) {
        const d = await monRes.json();
        setRecords(d.records || []);
        setPagination(d.pagination || { total: 0, totalPages: 1 });
      }
      if (rRes.ok) {
        const rd = await rRes.json();
        setRptraList(rd.rptraList || []);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, rptraId, dateFrom, month, year, status, onlyLate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openDetail = async (id) => {
    setLoadingDetail(true);
    setShowCorrectForm(false);
    try {
      const res = await fetch(`/api/monitoring/${id}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setDetailData(json.attendance);
        setCorrectionForm({
          newStatus: json.attendance.status,
          newCheckInTime: json.attendance.checkInAt
            ? formatShortTime(json.attendance.checkInAt).replace(" WIB", "")
            : "07:45",
          newCheckOutTime: json.attendance.checkOutAt
            ? formatShortTime(json.attendance.checkOutAt).replace(" WIB", "")
            : "16:00",
          reason: "",
        });
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSubmitCorrection = async (e) => {
    e.preventDefault();
    if (!detailData) return;
    setSavingCorrection(true);
    try {
      const res = await fetch("/api/monitoring/koreksi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceId: detailData.id,
          ...correctionForm,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({ type: "error", title: "Koreksi Gagal", message: json.error });
        return;
      }
      showToast({
        type: "success",
        title: "Koreksi Disimpan",
        message: "Data absensi diperbarui dan tercatat di audit log.",
      });
      setShowCorrectForm(false);
      await openDetail(detailData.id);
      loadData();
    } finally {
      setSavingCorrection(false);
    }
  };

  const handleDelete = async (record) => {
    setDeleteTarget(record);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const record = deleteTarget;
    setDeletingId(record.id);
    try {
      const res = await fetch(`/api/monitoring/${record.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        showToast({ type: "error", title: "Hapus Gagal", message: json.error });
        return;
      }
      showToast({
        type: "success",
        title: "Data Dihapus",
        message: `Absensi ${record.employee?.fullName} pada ${record.attendanceDate} berhasil dihapus.`,
      });
      if (detailData?.id === record.id) setDetailData(null);
      setDeleteTarget(null);
      await loadData();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama pegawai atau NIK..."
              className="input-field pl-10 py-2"
            />
          </div>

          {user.role === "SUPER_ADMIN" && (
            <select
              value={rptraId}
              onChange={(e) => {
                setRptraId(e.target.value);
                setPage(1);
              }}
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

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="input-field py-2 w-auto"
            title="Filter Tanggal Spesifik"
          />

          <select
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setDateFrom("");
              setPage(1);
            }}
            className="input-field py-2 w-auto"
          >
            <option value="">Semua Bulan</option>
            {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m) => (
              <option key={m} value={m}>
                Bulan {m}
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

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="input-field py-2 w-auto"
          >
            <option value="">Semua Status</option>
            <option value="HADIR">Hadir</option>
            <option value="TERLAMBAT">Terlambat</option>
            <option value="TIDAK_HADIR">Tidak Hadir</option>
            <option value="IZIN">Izin</option>
            <option value="SAKIT">Sakit</option>
            <option value="LIBUR">Hari Libur</option>
            <option value="CUTI">Cuti</option>
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyLate}
              onChange={(e) => {
                setOnlyLate(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300"
            />
            Hanya Terlambat
          </label>
        </div>
      </div>

      {/* Monitoring Table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <span className="text-sm font-bold text-navy-900">
            Data Monitoring Kehadiran ({pagination.total})
          </span>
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
                <th className="table-th">Status Kehadiran</th>
                <th className="table-th">Status Lokasi</th>
                <th className="table-th">Jarak GPS</th>
                <th className="table-th text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-sm text-slate-400">
                    Memuat data monitoring...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-sm text-slate-400">
                    Tidak ada data absensi ditemukan.
                  </td>
                </tr>
              ) : (
                records.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="table-td text-xs text-slate-500">
                      {(page - 1) * 20 + idx + 1}
                    </td>
                    <td className="table-td font-semibold text-navy-900">
                      {r.employee?.fullName}
                      {r.isCorrected && (
                        <span className="ml-1.5 text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                          Koreksi
                        </span>
                      )}
                    </td>
                    <td className="table-td font-mono text-xs">{r.employee?.nik}</td>
                    <td className="table-td text-xs">{r.rptra?.name}</td>
                    <td className="table-td font-mono text-xs">{r.attendanceDate}</td>
                    <td className="table-td font-mono text-xs">{formatShortTime(r.checkInAt)}</td>
                    <td className="table-td font-mono text-xs">{formatShortTime(r.checkOutAt)}</td>
                    <td className="table-td">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            ATTENDANCE_STATUS_META[r.status]?.badgeClass || ""
                          }`}
                        >
                          {ATTENDANCE_STATUS_META[r.status]?.shortLabel || r.status}
                        </span>
                        {r.isOffsite && (
                          <span className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                            Dinas Luar
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="table-td">
                      {r.checkInLocationStatus ? (
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            LOCATION_STATUS_META[r.checkInLocationStatus]?.badgeClass || ""
                          }`}
                        >
                          {LOCATION_STATUS_META[r.checkInLocationStatus]?.label ||
                            r.checkInLocationStatus}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="table-td font-mono text-xs">
                      {r.checkInDistance != null ? `${Math.round(r.checkInDistance)} m` : "-"}
                    </td>
                    <td className="table-td text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(r.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Detail</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(r)}
                            disabled={deletingId === r.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{deletingId === r.id ? "Menghapus..." : "Hapus"}</span>
                          </button>
                        )}
                      </div>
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

      {/* Detail & Correction Modal */}
      {(detailData || loadingDetail) && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Detail Absensi & Lokasi GPS
                </h3>
                <p className="text-xs text-slate-500">
                  {detailData?.employee?.fullName} ({detailData?.attendanceDate})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailData(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingDetail ? (
              <p className="py-10 text-center text-sm text-slate-400">Memuat detail...</p>
            ) : (
              <>
                {detailData.isSuspicious && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <div>
                      <p className="font-bold">Peringatan Anomali Lokasi / Indikasi Fake GPS</p>
                      <p className="mt-0.5">{detailData.suspiciousReason}</p>
                    </div>
                  </div>
                )}

                {detailData.hasLeaveProof && (
                  <a
                    href={`/api/absensi/cuti/bukti/${detailData.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 transition hover:bg-sky-100"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-sky-700" />
                      <span className="truncate font-semibold">
                        Bukti surat cuti: {detailData.leaveProofName || "Lihat berkas"}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold">Buka bukti</span>
                  </a>
                )}

                {(detailData.hasCheckInSelfie || detailData.hasCheckOutSelfie) && (
                  <div className="flex flex-wrap gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
                    {detailData.hasCheckInSelfie && (
                      <a
                        href={`/api/absensi/dinas-luar/bukti/${detailData.id}?type=CHECK_IN`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-800 transition hover:bg-sky-100"
                      >
                        <Camera className="h-4 w-4" />
                        Lihat selfie absen masuk
                      </a>
                    )}
                    {detailData.hasCheckOutSelfie && (
                      <a
                        href={`/api/absensi/dinas-luar/bukti/${detailData.id}?type=CHECK_OUT`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-800 transition hover:bg-sky-100"
                      >
                        <Camera className="h-4 w-4" />
                        Lihat selfie absen pulang
                      </a>
                    )}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                    <p className="font-bold text-navy-900 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-600" />
                      Absen Masuk
                    </p>
                    <p>Waktu: {formatShortTime(detailData.checkInAt)}</p>
                    <p>
                      Jarak:{" "}
                      {detailData.checkInDistance != null
                        ? `${Math.round(detailData.checkInDistance)} meter`
                        : "-"}
                    </p>
                    <p>
                      Akurasi GPS:{" "}
                      {detailData.checkInAccuracy != null
                        ? `±${Math.round(detailData.checkInAccuracy)} meter`
                        : "-"}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {detailData.checkInLat
                        ? `${detailData.checkInLat}, ${detailData.checkInLng}`
                        : "-"}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                    <p className="font-bold text-navy-900 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-navy-700" />
                      Absen Pulang
                    </p>
                    <p>Waktu: {formatShortTime(detailData.checkOutAt)}</p>
                    <p>
                      Jarak:{" "}
                      {detailData.checkOutDistance != null
                        ? `${Math.round(detailData.checkOutDistance)} meter`
                        : "-"}
                    </p>
                    <p>
                      Akurasi GPS:{" "}
                      {detailData.checkOutAccuracy != null
                        ? `±${Math.round(detailData.checkOutAccuracy)} meter`
                        : "-"}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {detailData.checkOutLat
                        ? `${detailData.checkOutLat}, ${detailData.checkOutLng}`
                        : "-"}
                    </p>
                  </div>
                </div>

                {detailData.checkInLat && (
                  <MapPreview
                    latitude={detailData.checkInLat}
                    longitude={detailData.checkInLng}
                    label={`Lokasi Absen Masuk — ${detailData.employee.fullName}`}
                    height={220}
                  />
                )}

                {/* Correction History */}
                {detailData.corrections?.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-navy-900">Riwayat Koreksi</p>
                    {detailData.corrections.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1"
                      >
                        <p className="font-semibold">
                          {c.previousStatus} → {c.newStatus} ({c.approvalStatus})
                        </p>
                        <p className="text-slate-600">Alasan: {c.reason}</p>
                        <p className="text-[11px] text-slate-400">
                          Oleh: {c.requestedBy?.username}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {canDelete && (
                  <div className="flex justify-end border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        const record = {
                          id: detailData.id,
                          attendanceDate: detailData.attendanceDate,
                          employee: detailData.employee,
                        };
                        handleDelete(record);
                      }}
                      disabled={deletingId === detailData.id}
                      className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                      {deletingId === detailData.id ? "Menghapus..." : "Hapus Data Absensi"}
                    </button>
                  </div>
                )}

                {/* Koreksi Form */}
                {canCorrect && (
                  <div className="pt-2 border-t border-slate-100">
                    {!showCorrectForm ? (
                      <button
                        type="button"
                        onClick={() => setShowCorrectForm(true)}
                        className="btn-secondary text-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Koreksi Data Absensi</span>
                      </button>
                    ) : (
                      <form
                        onSubmit={handleSubmitCorrection}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
                      >
                        <p className="text-xs font-bold text-navy-900">
                          Formulir Koreksi Absensi (Tercatat Audit Log)
                        </p>
                        <div className="grid sm:grid-cols-3 gap-3">
                          <div>
                            <label className="label-field">Status Baru</label>
                            <select
                              value={correctionForm.newStatus}
                              onChange={(e) =>
                                setCorrectionForm({ ...correctionForm, newStatus: e.target.value })
                              }
                              className="input-field py-2 text-xs"
                            >
                              <option value="HADIR">HADIR</option>
                              <option value="TERLAMBAT">TERLAMBAT</option>
                              <option value="IZIN">IZIN</option>
                              <option value="SAKIT">SAKIT</option>
                              <option value="CUTI">CUTI</option>
                              <option value="TIDAK_HADIR">TIDAK HADIR</option>
                            </select>
                          </div>
                          <div>
                            <label className="label-field">Jam Masuk (WIB)</label>
                            <input
                              type="time"
                              value={correctionForm.newCheckInTime}
                              onChange={(e) =>
                                setCorrectionForm({
                                  ...correctionForm,
                                  newCheckInTime: e.target.value,
                                })
                              }
                              className="input-field py-2 text-xs"
                            />
                          </div>
                          <div>
                            <label className="label-field">Jam Pulang (WIB)</label>
                            <input
                              type="time"
                              value={correctionForm.newCheckOutTime}
                              onChange={(e) =>
                                setCorrectionForm({
                                  ...correctionForm,
                                  newCheckOutTime: e.target.value,
                                })
                              }
                              className="input-field py-2 text-xs"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="label-field">Alasan Koreksi *</label>
                          <input
                            required
                            minLength={5}
                            value={correctionForm.reason}
                            onChange={(e) =>
                              setCorrectionForm({ ...correctionForm, reason: e.target.value })
                            }
                            placeholder="Contoh: Kendala jaringan saat jam masuk, dikonfirmasi koordinator"
                            className="input-field py-2 text-xs"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowCorrectForm(false)}
                            className="btn-secondary py-1.5 px-3 text-xs"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            disabled={savingCorrection}
                            className="btn-primary py-1.5 px-4 text-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{savingCorrection ? "Menyimpan..." : "Simpan Koreksi"}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[3px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deletingId) setDeleteTarget(null);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-attendance-title"
            aria-describedby="delete-attendance-description"
            className="w-full max-w-[420px] overflow-hidden rounded-2xl border border-white/70 bg-white shadow-[0_28px_90px_-28px_rgba(15,23,42,.55)] animate-[fade-in_160ms_ease-out]"
          >
            <div className="relative px-6 pb-5 pt-7 text-center">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={Boolean(deletingId)}
                aria-label="Tutup konfirmasi"
                className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/30 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-100 bg-gradient-to-br from-rose-50 to-orange-50 text-rose-600 shadow-sm">
                <Trash2 className="h-6 w-6" strokeWidth={1.8} />
              </div>
              <h2
                id="delete-attendance-title"
                className="mt-4 text-lg font-bold tracking-tight text-slate-900"
              >
                Hapus data absensi?
              </h2>
              <p
                id="delete-attendance-description"
                className="mx-auto mt-2 max-w-[330px] text-sm leading-6 text-slate-500"
              >
                Data ini akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
              </p>

              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-left">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {deleteTarget.employee?.fullName || "Pegawai"}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  Tanggal absensi
                  <span className="ml-auto font-mono font-medium text-slate-700">
                    {deleteTarget.attendanceDate}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={Boolean(deletingId)}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={Boolean(deletingId)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white shadow-[0_8px_18px_-10px_rgba(225,29,72,.8)] transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                {deletingId ? "Menghapus..." : "Ya, Hapus Data"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
