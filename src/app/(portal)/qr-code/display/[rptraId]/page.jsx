"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Printer, RefreshCw, QrCode, Clock } from "lucide-react";

export default function QrDisplayPage() {
  const params = useParams();
  const rptraId = params?.rptraId;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [clock, setClock] = useState("");

  const loadQr = useCallback(async () => {
    if (!rptraId) return;
    try {
      const res = await fetch(`/api/qrcode/display/${rptraId}`, { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [rptraId]);

  useEffect(() => {
    loadQr();
    const t = setInterval(loadQr, 30000);
    return () => clearInterval(t);
  }, [loadQr]);

  useEffect(() => {
    const tick = () => {
      setClock(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(new Date()) + " WIB"
      );
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/qr-code" className="btn-secondary text-xs">
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar QR</span>
        </Link>
        <div className="flex gap-2">
          <button type="button" onClick={loadQr} className="btn-secondary text-xs">
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </button>
          <button type="button" onClick={() => window.print()} className="btn-primary text-xs">
            <Printer className="w-4 h-4" />
            <span>Cetak Poster</span>
          </button>
        </div>
      </div>

      <div className="card max-w-2xl mx-auto p-8 sm:p-12 text-center space-y-6 border-2 border-navy-900/15">
        <div className="flex items-center justify-center gap-2 text-emerald-600 text-xs font-bold uppercase tracking-widest">
          <QrCode className="w-4 h-4" />
          <span>ABSENSI DIGITAL PJLP RPTRA</span>
        </div>

        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900">
            {data?.rptra?.name || "Memuat Lokasi RPTRA..."}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{data?.rptra?.address}</p>
        </div>

        {loading ? (
          <div className="h-72 w-72 mx-auto rounded-2xl bg-slate-100 animate-pulse" />
        ) : data?.qrPng ? (
          <div className="inline-block rounded-3xl border-4 border-navy-900 p-5 bg-white shadow-lg">
            <img src={data.qrPng} alt="QR Absensi RPTRA" className="w-72 h-72 mx-auto" />
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-sm text-slate-500">
            Belum ada QR Code aktif untuk RPTRA ini. Buat token baru di halaman QR Code.
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-600 pt-2">
          <span className="inline-flex items-center gap-1.5 font-mono font-bold text-navy-900 bg-slate-100 px-3 py-1.5 rounded-full">
            <Clock className="w-3.5 h-3.5 text-emerald-600" />
            {clock}
          </span>
          {data?.activeToken && (
            <span>
              Berlaku hingga:{" "}
              <strong>
                {new Date(data.activeToken.expiresAt).toLocaleString("id-ID", {
                  timeZone: "Asia/Jakarta",
                })}{" "}
                WIB
              </strong>
            </span>
          )}
        </div>

        <p className="text-xs text-slate-400">
          Pindai QR Code ini melalui halaman Absensi Saya dengan GPS aktif di area RPTRA.
        </p>
      </div>
    </div>
  );
}
