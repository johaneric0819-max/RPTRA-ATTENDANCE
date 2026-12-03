"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import jsQR from "jsqr";
import { motion } from "framer-motion";
import {
  Camera,
  RefreshCw,
  Upload,
  AlertCircle,
  X,
  ScanLine,
} from "lucide-react";

export default function QrScanner({ onScan, onClose, active = true }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const scannedRef = useRef(false);

  const [facingMode, setFacingMode] = useState("environment");
  const [cameraState, setCameraState] = useState("starting"); // starting | active | error
  const [errorMessage, setErrorMessage] = useState("");

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    scannedRef.current = false;
    setCameraState("starting");
    setErrorMessage("");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState("error");
      setErrorMessage(
        "Browser tidak mendukung akses kamera langsung (memerlukan HTTPS atau localhost). Gunakan unggah gambar QR di bawah."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState("active");

      const scanFrame = () => {
        if (scannedRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
          const w = video.videoWidth;
          const h = video.videoHeight;
          if (w > 0 && h > 0) {
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(video, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imageData.data, w, h, {
              inversionAttempts: "dontInvert",
            });
            if (code && code.data) {
              scannedRef.current = true;
              stopCamera();
              onScan(code.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      setCameraState("error");
      if (err?.name === "NotAllowedError") {
        setErrorMessage(
          "Izin kamera ditolak. Aktifkan izin kamera pada pengaturan browser Anda lalu coba lagi."
        );
      } else {
        setErrorMessage(
          "Kamera tidak dapat diakses. Pastikan tidak sedang dipakai aplikasi lain atau gunakan unggah gambar QR."
        );
      }
    }
  }, [facingMode, onScan, stopCamera]);

  useEffect(() => {
    if (active) {
      startCamera();
    }
    return () => stopCamera();
  }, [active, startCamera, stopCamera]);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, img.width, img.height);
        const code = jsQR(imgData.data, img.width, img.height);
        if (code && code.data) {
          stopCamera();
          onScan(code.data);
        } else {
          setErrorMessage("QR Code tidak terbaca pada gambar tersebut.");
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-navy-950 text-white overflow-hidden shadow-xl">
      {/* Scanner Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-navy-900/90">
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              cameraState === "active"
                ? "bg-emerald-400 animate-pulse"
                : cameraState === "error"
                ? "bg-rose-500"
                : "bg-amber-400 animate-pulse"
            }`}
          />
          <span className="text-xs font-semibold tracking-wide">
            {cameraState === "active"
              ? "Kamera Aktif — Arahkan ke QR Code RPTRA"
              : cameraState === "starting"
              ? "Mengaktifkan kamera..."
              : "Kamera Tidak Tersedia"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setFacingMode((m) => (m === "environment" ? "user" : "environment"))
            }
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
            title="Ganti Kamera"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
              title="Tutup Scanner"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Camera Viewport */}
      <div className="relative aspect-[4/3] sm:aspect-video w-full bg-black flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          className="h-full w-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Viewfinder Overlay */}
        {cameraState === "active" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-52 w-52 sm:h-60 sm:w-60 rounded-2xl border border-white/20 shadow-[0_0_0_9999px_rgba(6,13,26,0.52)]">
              {/* Corner brackets */}
              <span className="absolute -top-0.5 -left-0.5 h-6 w-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
              <span className="absolute -top-0.5 -right-0.5 h-6 w-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
              <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
              <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />

              {/* Animated Scan Line */}
              <motion.div
                animate={{ y: [12, 195, 12] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                className="mx-3 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#34d399]"
              />
            </div>
          </div>
        )}

        {/* Error Overlay */}
        {cameraState === "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-navy-950/95">
            <AlertCircle className="w-10 h-10 text-amber-400 mb-3" />
            <p className="text-sm text-slate-200 max-w-sm leading-relaxed">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={startCamera}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Camera className="w-4 h-4" />
              Coba Aktifkan Kamera Lagi
            </button>
          </div>
        )}
      </div>

      {/* Footer & Image Fallback */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-navy-900/90 border-t border-white/10">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <ScanLine className="w-4 h-4 text-emerald-400" />
          <span>Posisikan QR Code tepat di dalam kotak bidik</span>
        </div>

        <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition">
          <Upload className="w-3.5 h-3.5" />
          <span>Unggah Gambar QR</span>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>
      </div>
    </div>
  );
}
