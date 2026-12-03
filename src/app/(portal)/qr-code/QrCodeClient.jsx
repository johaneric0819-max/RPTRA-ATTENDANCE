"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  QrCode,
  Plus,
  Printer,
  Monitor,
  Power,
  X,
  Download,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";

export default function QrCodeClient({ user }) {
  const { showToast } = useToast();
  const [tokens, setTokens] = useState([]);
  const [rptraList, setRptraList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({
    rptraId: user.rptraId || "",
    label: "",
    scope: "BOTH",
    expiresInHours: "24",
    isSingleUse: false,
  });

  const [previewQr, setPreviewQr] = useState(null); // { token, qrPng }

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [qrRes, rRes] = await Promise.all([
        fetch("/api/qrcode", { cache: "no-store" }),
        fetch("/api/rptra", { cache: "no-store" }),
      ]);
      if (qrRes.ok) {
        const d = await qrRes.json();
        setTokens(d.tokens || []);
      }
      if (rRes.ok) {
        const rd = await rRes.json();
        setRptraList(rd.rptraList || []);
        if (!form.rptraId && rd.rptraList?.length > 0) {
          setForm((f) => ({ ...f, rptraId: rd.rptraList[0].id }));
        }
      }
    } finally {
      setLoading(false);
    }
  }, [form.rptraId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/qrcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({ type: "error", title: "Gagal Membuat QR", message: json.error });
        return;
      }
      showToast({
        type: "success",
        title: "QR Code Dinamis Dibuat",
        message: "Token QR terenkripsi siap digunakan.",
      });
      setForm((f) => ({ ...f, label: "" }));
      await loadData();
      openPreview(json.qrToken.id);
    } finally {
      setCreating(false);
    }
  };

  const openPreview = async (id) => {
    const res = await fetch(`/api/qrcode/${id}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setPreviewQr(json);
    }
  };

  const toggleActive = async (token) => {
    const res = await fetch(`/api/qrcode/${token.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !token.isActive }),
    });
    if (res.ok) {
      showToast({
        type: "info",
        title: token.isActive ? "QR Dinonaktifkan" : "QR Diaktifkan",
        message: token.label,
      });
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      {/* Create QR Card */}
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Generator QR Code Dinamis RPTRA
            </h2>
            <p className="text-xs text-slate-500">
              Token acak terenkripsi AES-256-GCM dengan hash SHA-256 tersimpan di server.
            </p>
          </div>
          {form.rptraId && (
            <Link
              href={`/qr-code/display/${form.rptraId}`}
              className="btn-secondary text-xs"
            >
              <Monitor className="w-4 h-4 text-emerald-600" />
              <span>Buka Layar Display RPTRA</span>
            </Link>
          )}
        </div>

        <form onSubmit={handleGenerate} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="label-field">Lokasi RPTRA</label>
            <select
              required
              disabled={user.role !== "SUPER_ADMIN"}
              value={form.rptraId}
              onChange={(e) => setForm({ ...form, rptraId: e.target.value })}
              className="input-field py-2 text-xs"
            >
              <option value="">Pilih RPTRA</option>
              {rptraList.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label-field">Label QR Code</label>
            <input
              required
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="Contoh: QR Shift Pagi"
              className="input-field py-2 text-xs"
            />
          </div>

          <div>
            <label className="label-field">Jenis Absensi</label>
            <select
              value={form.scope}
              onChange={(e) => setForm({ ...form, scope: e.target.value })}
              className="input-field py-2 text-xs"
            >
              <option value="BOTH">Masuk & Pulang</option>
              <option value="CHECK_IN">Khusus Masuk</option>
              <option value="CHECK_OUT">Khusus Pulang</option>
            </select>
          </div>

          <div>
            <label className="label-field">Masa Berlaku (Jam)</label>
            <input
              type="number"
              min={1}
              max={720}
              value={form.expiresInHours}
              onChange={(e) => setForm({ ...form, expiresInHours: e.target.value })}
              className="input-field py-2 text-xs font-mono"
            />
          </div>

          <button type="submit" disabled={creating} className="btn-primary py-2.5 justify-center text-xs">
            <Plus className="w-4 h-4" />
            <span>{creating ? "Membuat..." : "Generate QR Baru"}</span>
          </button>
        </form>
      </div>

      {/* Token List */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-navy-900">Daftar Token QR Code</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="table-th">Label</th>
                <th className="table-th">RPTRA</th>
                <th className="table-th">Cakupan</th>
                <th className="table-th">Kedaluwarsa (WIB)</th>
                <th className="table-th">Dipindai</th>
                <th className="table-th">Status</th>
                <th className="table-th text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-sm text-slate-400">
                    Memuat token QR...
                  </td>
                </tr>
              ) : tokens.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-sm text-slate-400">
                    Belum ada QR Code dibuat.
                  </td>
                </tr>
              ) : (
                tokens.map((t) => {
                  const expired = new Date(t.expiresAt) <= new Date();
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="table-td font-semibold text-navy-900">{t.label}</td>
                      <td className="table-td text-xs">{t.rptra?.name}</td>
                      <td className="table-td text-xs">{t.scope}</td>
                      <td className="table-td font-mono text-xs">
                        {new Date(t.expiresAt).toLocaleString("id-ID", {
                          timeZone: "Asia/Jakarta",
                        })}
                      </td>
                      <td className="table-td font-mono text-xs">{t.usedCount}x</td>
                      <td className="table-td">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                            !t.isActive || expired
                              ? "bg-slate-100 text-slate-500 border-slate-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                        >
                          {!t.isActive ? "Nonaktif" : expired ? "Kedaluwarsa" : "Aktif"}
                        </span>
                      </td>
                      <td className="table-td text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPreview(t.id)}
                            className="btn-secondary py-1 px-2.5 text-xs"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Tampilkan / Cetak</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleActive(t)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title={t.isActive ? "Nonaktifkan" : "Aktifkan"}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable QR Modal */}
      {previewQr && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-md p-6 text-center space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="text-left">
                <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
                  {previewQr.token.rptra?.name}
                </p>
                <h3 className="text-base font-bold text-navy-900">{previewQr.token.label}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewQr(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl border-2 border-navy-900/10 bg-white p-4 inline-block">
              <img
                src={previewQr.qrPng}
                alt={previewQr.token.label}
                className="w-64 h-64 mx-auto"
              />
            </div>

            <p className="text-xs text-slate-500">
              Berlaku hingga:{" "}
              <span className="font-mono font-semibold text-navy-900">
                {new Date(previewQr.token.expiresAt).toLocaleString("id-ID", {
                  timeZone: "Asia/Jakarta",
                })}{" "}
                WIB
              </span>
            </p>

            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <a
                href={previewQr.qrPng}
                download={`QR-${previewQr.token.rptra?.code || "RPTRA"}.png`}
                className="btn-secondary text-xs"
              >
                <Download className="w-4 h-4" />
                <span>Unduh PNG</span>
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-primary text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Poster QR</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
