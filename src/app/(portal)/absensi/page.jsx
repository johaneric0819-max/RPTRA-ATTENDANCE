"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  QrCode,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Navigation,
  RefreshCw,
  LogIn,
  LogOut,
  ShieldCheck,
  FileText,
} from "lucide-react";
import QrScanner from "@/components/QrScanner";
import { useToast } from "@/components/ToastProvider";
import { ATTENDANCE_STATUS_META } from "@/lib/constants";

function clientHaversine(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function formatWibTime(dt) {
  if (!dt) return "-";
  return (
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(dt)) + " WIB"
  );
}

export default function AbsensiPage() {
  const { showToast } = useToast();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [liveClock, setLiveClock] = useState("");
  const [liveDate, setLiveDate] = useState("");

  // GPS State
  const [gps, setGps] = useState({
    state: "idle", // idle | locating | ready | denied | error
    latitude: null,
    longitude: null,
    accuracy: null,
    error: "",
  });

  // Scanner & Submission State
  const [scannerMode, setScannerMode] = useState(null); // null | CHECK_IN | CHECK_OUT
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null); // { success, title, message, details }
  const [holidayConfirmed, setHolidayConfirmed] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/absensi/status", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setStatusData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const requestGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGps({
        state: "error",
        latitude: null,
        longitude: null,
        accuracy: null,
        error: "Browser Anda tidak mendukung Geolocation API.",
      });
      return Promise.reject(new Error("Geolocation tidak didukung."));
    }

    setGps((prev) => ({ ...prev, state: "locating", error: "" }));

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            state: "ready",
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
            error: "",
          };
          setGps(coords);
          resolve(coords);
        },
        (err) => {
          let message = "Gagal mengambil lokasi GPS.";
          let state = "error";
          if (err.code === 1) {
            state = "denied";
            message =
              "Izin lokasi GPS ditolak. Aktifkan izin lokasi di browser Anda untuk melakukan absensi.";
          } else if (err.code === 2) {
            message = "Sinyal GPS tidak tersedia. Pastikan GPS perangkat dalam keadaan aktif.";
          } else if (err.code === 3) {
            message = "Waktu pencarian GPS habis. Coba pindah ke area terbuka lalu muat ulang.";
          }
          setGps({
            state,
            latitude: null,
            longitude: null,
            accuracy: null,
            error: message,
          });
          reject(new Error(message));
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        }
      );
    });
  }, []);

  useEffect(() => {
    fetchStatus();
    requestGps().catch(() => {});
  }, [fetchStatus, requestGps]);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setLiveClock(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(now)
      );
      setLiveDate(
        new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(now)
      );
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleStartScan = async (punchType) => {
    setSubmitResult(null);
    if (statusData?.holiday && !holidayConfirmed) {
      showToast({
        type: "error",
        title: "Konfirmasi Libur Diperlukan",
        message: "Centang konfirmasi hari libur sebelum memulai absensi.",
      });
      return;
    }
    try {
      if (!holidayConfirmed) {
        await requestGps();
      }
      setScannerMode(punchType);
    } catch (err) {
      showToast({
        type: "error",
        title: "GPS Wajib Aktif",
        message: err.message,
      });
    }
  };

  const handleQrDecoded = async (qrPayload) => {
    const punchType = scannerMode;
    setScannerMode(null);
    setSubmitting(true);

    try {
      // Refresh latest GPS coordinates right before submit
      const freshGps = holidayConfirmed
        ? { latitude: null, longitude: null, accuracy: null }
        : gps.state === "ready" && gps.latitude != null
          ? gps
          : await requestGps();

      const res = await fetch("/api/absensi/punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrPayload,
          latitude: freshGps.latitude,
          longitude: freshGps.longitude,
          accuracy: freshGps.accuracy,
          punchType,
          holidayConfirmed,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setSubmitResult({
          success: false,
          title: "Absensi Gagal Diverifikasi",
          message: json.error || "Terjadi kesalahan saat memproses absensi.",
        });
        showToast({
          type: "error",
          title: "Absensi Ditolak",
          message: json.error,
        });
        return;
      }

      setSubmitResult({
        success: true,
        title: json.message,
        message: json.data.isHoliday
          ? `Dicatat sebagai Hari Libur pada ${formatWibTime(json.data.punchedAt)} · Validasi jarak lokasi dilewati sesuai konfirmasi.`
          : `Tercatat pada ${formatWibTime(json.data.punchedAt)} · ${json.data.shiftLabel} · Jarak ${
              json.data.distanceMeters
            } meter dari ${json.data.rptraName}.`,
        details: json.data,
      });
      showToast({
        type: "success",
        title: "Absensi Berhasil",
        message: json.message,
      });
      await fetchStatus();
    } catch (err) {
      setSubmitResult({
        success: false,
        title: "Gagal Mengirim Absensi",
        message: err.message || "Periksa koneksi internet dan GPS Anda.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="h-36 rounded-2xl bg-slate-200 animate-pulse" />
        <div className="h-48 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!statusData?.employee) {
    return (
      <div className="max-w-xl mx-auto card p-8 text-center">
        <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-navy-900">Profil Pegawai Tidak Terhubung</h2>
        <p className="mt-2 text-sm text-slate-600">
          Akun ini bertindak sebagai pengelola sistem dan tidak memiliki profil pegawai PJLP
          untuk melakukan absensi pribadi.
        </p>
      </div>
    );
  }

  const {
    employee,
    registeredLocations = [],
    todayRecord,
    workSchedule,
    recentAttendances,
    shift,
    isWeekend,
    holiday,
  } = statusData;

  const nearestLocation =
    gps.state === "ready"
      ? registeredLocations
          .map((location) => ({
            ...location,
            distance: clientHaversine(
              gps.latitude,
              gps.longitude,
              location.latitude,
              location.longitude
            ),
          }))
          .sort((a, b) => a.distance - b.distance)[0] || null
      : null;

  const withinRadius =
    nearestLocation
      ? nearestLocation.distance <= nearestLocation.radiusMeters
      : null;

  const hasCheckedIn = Boolean(todayRecord?.checkInAt);
  const hasCheckedOut = Boolean(todayRecord?.checkOutAt);
  const attendanceClosed = ["CUTI", "LIBUR"].includes(todayRecord?.status);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Employee Header & Live WIB Clock */}
      <div className="rounded-2xl bg-navy-900 text-white p-5 sm:p-6 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-14 w-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-lg font-bold text-emerald-300 shrink-0">
              {employee.fullName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="text-xs text-emerald-400 font-semibold">Halo, Selamat Bertugas</p>
              <h2 className="text-lg sm:text-xl font-bold leading-tight">
                {employee.fullName}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Penempatan: {employee.rptraName} · NIK {employee.nik}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 sm:text-right">
            <p className="text-xl sm:text-2xl font-mono font-bold tracking-tight text-emerald-400 tabular-nums">
              {liveClock} <span className="text-xs font-sans font-semibold">WIB</span>
            </p>
            <p className="text-xs text-slate-300">{liveDate}</p>
          </div>
        </div>
      </div>

      {/* GPS Status Card */}
      <div className="card p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                gps.state === "ready"
                  ? withinRadius === false
                    ? "bg-amber-50 text-amber-600"
                    : "bg-emerald-50 text-emerald-600"
                  : gps.state === "locating"
                  ? "bg-sky-50 text-sky-600"
                  : "bg-rose-50 text-rose-600"
              }`}
            >
              <Navigation className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-navy-900">
                Status Lokasi GPS Perangkat
              </p>
              {gps.state === "locating" && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Sedang mengambil titik koordinat GPS akurat...
                </p>
              )}
              {gps.state === "ready" && (
                <div className="mt-1 space-y-1">
                  <p className="text-xs text-slate-600 font-mono">
                    {gps.latitude.toFixed(6)}, {gps.longitude.toFixed(6)} · Akurasi ±
                    {gps.accuracy} m
                  </p>
                  {nearestLocation && (
                    <p
                      className={`text-xs font-semibold ${
                        withinRadius ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {withinRadius
                        ? `✓ Dekat ${nearestLocation.rptraName} (${nearestLocation.distance}m / maks ${nearestLocation.radiusMeters}m)`
                        : `✕ Jarak ke ${nearestLocation.rptraName}: ${nearestLocation.distance}m / maks ${nearestLocation.radiusMeters}m`}
                    </p>
                  )}
                  {!nearestLocation && (
                    <p className="text-xs text-amber-700 font-medium">
                      Belum ada titik GPS aktif yang terdaftar.
                    </p>
                  )}
                </div>
              )}
              {(gps.state === "denied" || gps.state === "error") && (
                <div className="mt-1 space-y-1.5">
                  <p className="text-xs text-rose-600 font-medium">{gps.error}</p>
                  <p className="text-[11px] text-slate-500">
                    Petunjuk: Klik ikon gembok/izin di address bar browser → Lokasi → Izinkan,
                    lalu tekan Muat Ulang GPS.
                  </p>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => requestGps().catch(() => {})}
            className="btn-secondary py-2 px-3 text-xs shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${gps.state === "locating" ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Perbarui GPS</span>
          </button>
        </div>
      </div>

      {(holiday || isWeekend) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={holidayConfirmed}
              onChange={(event) => setHolidayConfirmed(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
            />
            <span>
              <span className="block text-sm font-bold text-amber-900">
                {holiday ? `Konfirmasi Hari Libur: ${holiday.name}` : "Konfirmasi Libur Akhir Pekan"}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-amber-800">
                {holiday
                  ? "Dengan mencentang ini, absensi dicatat sebagai hari libur dan validasi jarak lokasi tidak diterapkan."
                  : "Jika tidak bertugas hari ini, centang pilihan ini. Absensi akan dicatat sebagai hari libur tanpa validasi jarak lokasi."}
              </span>
            </span>
          </label>
        </div>
      )}

      {/* Today Attendance Action Card */}
      <div className="card p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-navy-900">Absensi Hari Ini</h3>
            <p className="text-xs text-slate-500">
              Jadwal: {shift?.label || "Shift Pagi"} · Masuk{" "}
              {shift?.checkInStart || "06:30"} · Pulang{" "}
              {shift?.checkOutTime || "13:30"} WIB
            </p>
          </div>
          {todayRecord && (
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                ATTENDANCE_STATUS_META[todayRecord.status]?.badgeClass || ""
              }`}
            >
              {ATTENDANCE_STATUS_META[todayRecord.status]?.shortLabel || todayRecord.status}
            </span>
          )}
        </div>

        {/* Check-in & Check-out status tiles */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <LogIn className="w-4 h-4 text-emerald-600" />
              <span>Absen Masuk</span>
            </div>
            <p className="mt-2 text-lg font-bold font-mono text-navy-900 tabular-nums">
              {hasCheckedIn ? formatWibTime(todayRecord.checkInAt) : "Belum Absen"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <LogOut className="w-4 h-4 text-navy-700" />
              <span>Absen Pulang</span>
            </div>
            <p className="mt-2 text-lg font-bold font-mono text-navy-900 tabular-nums">
              {hasCheckedOut ? formatWibTime(todayRecord.checkOutAt) : "Belum Absen"}
            </p>
          </div>
        </div>

        {todayRecord?.status === "CUTI" ? (
          <div className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                <FileText className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-sky-900">Cuti hari ini telah dicatat</p>
                <p className="mt-0.5 text-xs text-sky-700">
                  Surat bukti: {todayRecord.leaveProofName || "Surat cuti"}
                </p>
              </div>
            </div>
            {todayRecord.hasLeaveProof && (
              <a
                href={`/api/absensi/cuti/bukti/${todayRecord.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-800 transition hover:bg-sky-100"
              >
                <FileText className="h-3.5 w-3.5" />
                Lihat Surat
              </a>
            )}
          </div>
        ) : null}

        {/* Submission Feedback */}
        <AnimatePresence>
          {submitting && (
            <motion.div
              key="submitting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-sky-200 bg-sky-50 p-4 flex items-center gap-3 text-sm text-sky-800"
            >
              <Loader2 className="w-5 h-5 animate-spin text-sky-600 shrink-0" />
              <span>Memverifikasi keaslian QR Code, radius GPS, dan mencatat absensi...</span>
            </motion.div>
          )}

          {submitResult && (
            <motion.div
              key="submit-result"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className={`rounded-2xl border p-5 ${
                submitResult.success
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-rose-200 bg-rose-50 text-rose-900"
              }`}
            >
              <div className="flex items-start gap-3">
                {submitResult.success ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-6 h-6 text-rose-600 shrink-0" />
                )}
                <div className="space-y-1">
                  <p className="text-sm font-bold">{submitResult.title}</p>
                  <p className="text-xs leading-relaxed">{submitResult.message}</p>
                  {submitResult.details?.isSuspicious && (
                    <p className="text-xs font-semibold text-amber-700 mt-1">
                      ⚠️ Catatan: Sistem mendeteksi anomali GPS dan menandai catatan untuk
                      ditinjau admin.
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* QR Scanner Viewport */}
        {scannerMode && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <QrScanner
              active={Boolean(scannerMode)}
              onScan={handleQrDecoded}
              onClose={() => setScannerMode(null)}
            />
          </motion.div>
        )}

        {/* Primary Action Buttons */}
        {!scannerMode && (
          <div className="grid sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={hasCheckedIn || submitting || attendanceClosed}
              onClick={() => handleStartScan("CHECK_IN")}
              className={`flex items-center justify-center gap-2.5 rounded-2xl py-4 px-5 text-sm font-bold transition shadow-sm ${
                hasCheckedIn
                  ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                  : "bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.99]"
              }`}
            >
              <QrCode className="w-5 h-5" />
              <span>{hasCheckedIn ? "Sudah Absen Masuk" : "Scan QR Absen Masuk"}</span>
            </button>

            <button
              type="button"
              disabled={!hasCheckedIn || hasCheckedOut || submitting || attendanceClosed}
              onClick={() => handleStartScan("CHECK_OUT")}
              className={`flex items-center justify-center gap-2.5 rounded-2xl py-4 px-5 text-sm font-bold transition shadow-sm ${
                !hasCheckedIn || hasCheckedOut
                  ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                  : "bg-navy-900 text-white hover:bg-navy-800 active:scale-[0.99]"
              }`}
            >
              <QrCode className="w-5 h-5" />
              <span>
                {hasCheckedOut
                  ? "Sudah Absen Pulang"
                  : !hasCheckedIn
                  ? "Absen Pulang (Masuk Dulu)"
                  : "Scan QR Absen Pulang"}
              </span>
            </button>

          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Absensi reguler menggunakan QR dan verifikasi lokasi sesuai ketentuan RPTRA.
          </span>
        </div>
      </div>

      {/* Recent Attendance History */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-navy-900">Riwayat Absensi Terbaru</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {(recentAttendances || []).length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">
              Belum ada catatan absensi.
            </p>
          ) : (
            recentAttendances.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-mono font-bold text-navy-900">
                    {item.attendanceDate}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Masuk: {formatWibTime(item.checkInAt)} · Pulang:{" "}
                    {formatWibTime(item.checkOutAt)}
                  </p>
                  {item.shiftType && (
                    <p className="mt-0.5 text-[11px] font-semibold text-slate-600">
                      {item.shiftType === "SHIFT_PAGI"
                        ? "Shift Pagi"
                        : item.shiftType === "SHIFT_SIANG"
                          ? "Shift Siang"
                          : item.shiftType === "SHIFT_AKHIR_PEKAN"
                            ? "Shift Akhir Pekan"
                            : item.isHoliday
                              ? "Hari Libur"
                              : item.shiftType}
                    </p>
                  )}
                  {item.isOffsite && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">
                                Dinas Luar
                              </span>
                              {item.checkInSelfieName && (
                                <a
                                  href={`/api/absensi/dinas-luar/bukti/${item.id}?type=CHECK_IN`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-semibold text-sky-700 hover:underline"
                                >
                                  Selfie masuk
                                </a>
                              )}
                              {item.checkOutSelfieName && (
                                <a
                                  href={`/api/absensi/dinas-luar/bukti/${item.id}?type=CHECK_OUT`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-semibold text-sky-700 hover:underline"
                                >
                                  Selfie pulang
                                </a>
                              )}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {item.checkInDistance != null && (
                    <span className="text-[11px] font-mono text-slate-500 inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {Math.round(item.checkInDistance)}m
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      ATTENDANCE_STATUS_META[item.status]?.badgeClass || ""
                    }`}
                  >
                    {ATTENDANCE_STATUS_META[item.status]?.shortLabel || item.status}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
