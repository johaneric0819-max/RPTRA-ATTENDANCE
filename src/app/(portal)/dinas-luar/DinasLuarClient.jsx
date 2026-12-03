"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock3,
  Loader2,
  MapPin,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { ATTENDANCE_STATUS_META } from "@/lib/constants";

function formatWibTime(value) {
  if (!value) return "-";
  return `${new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(value))} WIB`;
}

export default function DinasLuarClient({ user }) {
  const { showToast } = useToast();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedPunch, setSelectedPunch] = useState(null);
  const [cameraState, setCameraState] = useState("idle");
  const [cameraError, setCameraError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [gps, setGps] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const loadStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/absensi/status", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal memuat status absensi.");
      setStatusData(data);
      setLoadError("");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus().catch((err) => {
      setLoadError(err.message || "Gagal memuat status absensi.");
      showToast({ type: "error", title: "Gagal Memuat Absensi", message: err.message });
    });
  }, [loadStatus, showToast]);

  useEffect(() => {
    if (!selectedPunch) {
      setCameraState("idle");
      return;
    }

    let active = true;
    setCameraState("starting");
    setCameraError("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("error");
      setCameraError("Browser tidak mendukung kamera langsung. Gunakan HTTPS atau localhost.");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      })
      .then(async (stream) => {
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraState("active");
      })
      .catch((err) => {
        if (!active) return;
        setCameraState("error");
        setCameraError(
          err?.name === "NotAllowedError"
            ? "Izin kamera ditolak. Izinkan kamera untuk mengambil selfie dinas luar."
            : "Kamera tidak dapat diakses. Pastikan kamera tidak dipakai aplikasi lain."
        );
      });

    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [selectedPunch]);

  const requestLocation = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Browser tidak mendukung fitur lokasi."));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const location = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: Math.round(position.coords.accuracy),
          };
          setGps(location);
          resolve(location);
        },
        (err) => {
          const message =
            err.code === 1
              ? "Izin lokasi ditolak. Aktifkan izin lokasi browser untuk absen dinas luar."
              : err.code === 3
                ? "Waktu pencarian GPS habis. Coba lagi di area terbuka."
                : "Lokasi GPS tidak tersedia. Pastikan GPS perangkat aktif.";
          reject(new Error(message));
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });

  const captureAndSubmit = async () => {
    if (!selectedPunch || !videoRef.current || cameraState !== "active") return;
    setSubmitting(true);
    setResult(null);

    try {
      const location = await requestLocation();
      const video = videoRef.current;
      if (!video.videoWidth || !video.videoHeight) {
        throw new Error("Kamera belum siap. Tunggu sebentar lalu coba lagi.");
      }

      const capturedAt = new Date();
      const scale = Math.min(1, 1280 / video.videoWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Tidak dapat memproses foto selfie.");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const fontSize = Math.max(16, Math.round(canvas.width * 0.022));
      const lineHeight = Math.round(fontSize * 1.5);
      const padding = Math.round(fontSize * 0.8);
      const timestamp = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "long",
        timeStyle: "medium",
      }).format(capturedAt);
      const lines = [
        `DINAS LUAR · ${timestamp} WIB`,
        `Lokasi: ${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`,
        `Akurasi GPS: ±${location.accuracy} m`,
      ];
      const boxHeight = padding * 2 + lines.length * lineHeight;
      context.fillStyle = "rgba(2, 6, 23, 0.76)";
      context.fillRect(0, canvas.height - boxHeight, canvas.width, boxHeight);
      context.fillStyle = "#ffffff";
      context.font = `600 ${fontSize}px system-ui, sans-serif`;
      lines.forEach((line, index) => {
        context.fillText(
          line,
          padding,
          canvas.height - boxHeight + padding + fontSize + index * lineHeight,
          canvas.width - padding * 2
        );
      });

      const selfie = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.88)
      );
      if (!selfie) throw new Error("Foto selfie gagal diproses.");

      const formData = new FormData();
      formData.append("punchType", selectedPunch);
      formData.append("latitude", String(location.latitude));
      formData.append("longitude", String(location.longitude));
      formData.append("accuracy", String(location.accuracy));
      formData.append("capturedAt", capturedAt.toISOString());
      formData.append(
        "selfie",
        selfie,
        `dinas-luar-${selectedPunch.toLowerCase()}-${capturedAt.getTime()}.jpg`
      );

      const response = await fetch("/api/absensi/dinas-luar", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Absensi dinas luar gagal dikirim.");

      setResult({
        success: true,
        title: data.message,
        message: `Tercatat pukul ${formatWibTime(data.data.punchedAt)} · Lokasi ${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}.`,
      });
      showToast({ type: "success", title: "Dinas Luar Tercatat", message: data.message });
      setSelectedPunch(null);
      await loadStatus();
    } catch (err) {
      setResult({
        success: false,
        title: "Absensi Dinas Luar Gagal",
        message: err.message || "Pastikan kamera dan izin lokasi aktif, lalu coba lagi.",
      });
      showToast({ type: "error", title: "Dinas Luar Gagal", message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="card mx-auto max-w-3xl p-8 text-center text-sm text-slate-400">Memuat status absensi...</div>;
  }

  if (loadError) {
    return (
      <div className="card mx-auto max-w-xl p-8 text-center">
        <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
        <h2 className="text-lg font-bold text-navy-900">Status Absensi Tidak Tersedia</h2>
        <p className="mt-2 text-sm text-slate-600">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            loadStatus().catch((err) => {
              setLoadError(err.message || "Gagal memuat status absensi.");
              showToast({ type: "error", title: "Gagal Memuat Absensi", message: err.message });
            });
          }}
          className="mt-5 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  if (!statusData?.employee) {
    return (
      <div className="card mx-auto max-w-xl p-8 text-center">
        <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
        <h2 className="text-lg font-bold text-navy-900">Profil Pegawai Tidak Terhubung</h2>
        <p className="mt-2 text-sm text-slate-600">Akun ini tidak memiliki profil pegawai untuk melakukan dinas luar.</p>
      </div>
    );
  }

  const attendance = statusData.todayRecord;
  const hasCheckedIn = Boolean(attendance?.checkInAt);
  const hasCheckedOut = Boolean(attendance?.checkOutAt);
  const isClosed = ["CUTI", "LIBUR"].includes(attendance?.status);
  const availablePunch = !isClosed
    ? !hasCheckedIn
      ? "CHECK_IN"
      : !hasCheckedOut
        ? "CHECK_OUT"
        : null
    : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="overflow-hidden rounded-2xl bg-navy-900 text-white shadow-card">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-sky-300/25 bg-sky-400/15 text-sky-300">
              <MapPin className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-300">Menu Khusus</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight">Absensi Dinas Luar</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
                Gunakan saat bertugas di luar lokasi RPTRA. Absen memakai selfie langsung dengan timestamp dan koordinat GPS pada foto.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 sm:text-right">
            <p className="text-xs text-slate-400">Pegawai</p>
            <p className="mt-1 text-sm font-semibold text-white">{statusData.employee.fullName || user.fullName}</p>
            <p className="mt-0.5 text-xs text-slate-400">{statusData.employee.rptraName}</p>
          </div>
        </div>
      </header>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-navy-900">Status Absensi Hari Ini</h2>
            <p className="mt-1 text-xs text-slate-500">
              {statusData.today} · {statusData.shift?.label || "Jadwal kerja"}
            </p>
          </div>
          {attendance?.status && (
            <span className={`inline-flex w-fit items-center rounded-full border px-3 py-1 text-xs font-semibold ${ATTENDANCE_STATUS_META[attendance.status]?.badgeClass || "border-slate-200 bg-slate-50 text-slate-700"}`}>
              {ATTENDANCE_STATUS_META[attendance.status]?.shortLabel || attendance.status}
            </span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Clock3 className="h-4 w-4 text-emerald-600" /> Absen Masuk
            </p>
            <p className="mt-2 font-mono text-lg font-bold text-navy-900">{formatWibTime(attendance?.checkInAt)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Clock3 className="h-4 w-4 text-sky-600" /> Absen Pulang
            </p>
            <p className="mt-2 font-mono text-lg font-bold text-navy-900">{formatWibTime(attendance?.checkOutAt)}</p>
          </div>
        </div>

        {isClosed ? (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Absensi dinas luar tidak tersedia karena status hari ini sudah{" "}
            <strong>{attendance.status === "CUTI" ? "Cuti" : "Libur"}</strong>.
          </div>
        ) : availablePunch ? (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setSelectedPunch(availablePunch);
              }}
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-sky-600 px-5 py-4 text-sm font-bold text-white shadow-sm transition hover:bg-sky-700 active:scale-[0.99]"
            >
              <Camera className="h-5 w-5" />
              {availablePunch === "CHECK_IN" ? "Mulai Absen Masuk Dinas Luar" : "Mulai Absen Pulang Dinas Luar"}
            </button>
            <p className="mt-2 text-center text-xs text-slate-500">
              Kamera dan lokasi perangkat harus diizinkan. Validasi radius RPTRA tidak diterapkan.
            </p>
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
            Absensi masuk dan pulang hari ini sudah tercatat.
          </div>
        )}
      </section>

      {selectedPunch && (
        <section className="overflow-hidden rounded-2xl border border-sky-200 bg-slate-950 text-white shadow-lg">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div>
              <p className="text-sm font-bold">Selfie Absensi Dinas Luar</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {selectedPunch === "CHECK_IN" ? "Absen masuk" : "Absen pulang"} · {statusData.today}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPunch(null)}
              disabled={submitting}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              Batal
            </button>
          </div>
          {cameraError ? (
            <div className="p-5 text-sm text-rose-200">{cameraError}</div>
          ) : (
            <div className="relative aspect-[4/3] max-h-[480px] bg-black sm:aspect-video">
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
              {cameraState !== "active" && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 text-sm text-slate-200">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Mengaktifkan kamera...
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 to-transparent p-4 pt-12">
                <p className="text-xs font-semibold text-white">Pastikan wajah terlihat jelas</p>
                <p className="mt-1 text-[11px] text-slate-200">Timestamp dan koordinat GPS akan tertulis pada foto.</p>
              </div>
            </div>
          )}
          {gps && (
            <p className="flex items-center gap-2 px-4 pt-3 text-xs text-slate-300">
              <MapPin className="h-3.5 w-3.5 text-sky-300" />
              {gps.latitude.toFixed(6)}, {gps.longitude.toFixed(6)} · Akurasi ±{gps.accuracy} m
            </p>
          )}
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-5 text-slate-300">
              Foto dan koordinat disimpan sebagai bukti absensi dan dapat dilihat admin.
            </p>
            <button
              type="button"
              onClick={captureAndSubmit}
              disabled={cameraState !== "active" || submitting}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              {submitting ? "Mengambil foto & mencatat..." : "Ambil Selfie & Catat Absensi"}
            </button>
          </div>
        </section>
      )}

      {result && (
        <div className={`flex items-start gap-3 rounded-xl border p-4 ${result.success ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-900"}`}>
          {result.success ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />}
          <div>
            <p className="text-sm font-bold">{result.title}</p>
            <p className="mt-1 text-xs leading-5">{result.message}</p>
          </div>
        </div>
      )}

      <section className="rounded-xl border border-sky-100 bg-sky-50/70 p-4">
        <div className="flex items-start gap-2.5 text-xs leading-5 text-sky-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
          <p>Gunakan menu ini hanya saat melaksanakan tugas di luar lokasi RPTRA. Selfie diambil langsung dari kamera, sementara waktu dan koordinat juga dicatat di server.</p>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-bold text-navy-900">Riwayat Dinas Luar</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {(statusData.recentAttendances || []).filter((item) => item.isOffsite).length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">Belum ada riwayat dinas luar.</p>
          ) : (
            statusData.recentAttendances.filter((item) => item.isOffsite).map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div>
                  <p className="text-xs font-mono font-bold text-navy-900">{item.attendanceDate}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Masuk: {formatWibTime(item.checkInAt)} · Pulang: {formatWibTime(item.checkOutAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {item.checkInSelfieName && (
                    <a href={`/api/absensi/dinas-luar/bukti/${item.id}?type=CHECK_IN`} target="_blank" rel="noreferrer" className="font-semibold text-sky-700 hover:underline">
                      Selfie masuk
                    </a>
                  )}
                  {item.checkOutSelfieName && (
                    <a href={`/api/absensi/dinas-luar/bukti/${item.id}?type=CHECK_OUT`} target="_blank" rel="noreferrer" className="font-semibold text-sky-700 hover:underline">
                      Selfie pulang
                    </a>
                  )}
                  <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${ATTENDANCE_STATUS_META[item.status]?.badgeClass || "border-slate-200 bg-slate-50 text-slate-700"}`}>
                    {ATTENDANCE_STATUS_META[item.status]?.shortLabel || item.status}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
