"use client";

import { useState, useEffect, useCallback } from "react";
import { Send, CheckCircle2, XCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

export default function TelegramClient() {
  const { showToast } = useToast();
  const [config, setConfig] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [form, setForm] = useState({
    botName: "Absensi PJLP RPTRA Bot",
    defaultChatId: "",
    isEnabled: true,
    notifyCheckIn: true,
    notifyCheckOut: true,
    notifySuspicious: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, lRes] = await Promise.all([
        fetch("/api/telegram/setting", { cache: "no-store" }),
        fetch("/api/telegram/riwayat", { cache: "no-store" }),
      ]);
      if (sRes.ok) {
        const d = await sRes.json();
        setConfig(d);
        if (d.setting) {
          setForm({
            botName: d.setting.botName || "Absensi PJLP RPTRA Bot",
            defaultChatId: d.setting.defaultChatId || "",
            isEnabled: d.setting.isEnabled !== false,
            notifyCheckIn: d.setting.notifyCheckIn !== false,
            notifyCheckOut: d.setting.notifyCheckOut !== false,
            notifySuspicious: d.setting.notifySuspicious !== false,
          });
        }
      }
      if (lRes.ok) {
        const ld = await lRes.json();
        setLogs(ld.notifications || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/telegram/setting", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        showToast({
          type: "success",
          title: "Pengaturan Disimpan",
          message: "Konfigurasi Telegram Bot diperbarui.",
        });
        loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await fetch("/api/telegram/setting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: form.defaultChatId }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast({ type: "success", title: "Test Terkirim", message: json.message });
      } else {
        showToast({ type: "error", title: "Test Gagal", message: json.error });
      }
      loadData();
    } finally {
      setTesting(false);
    }
  };

  const handleRetry = async (id) => {
    const res = await fetch(`/api/telegram/riwayat/${id}/retry`, { method: "POST" });
    const json = await res.json();
    if (json.success) {
      showToast({ type: "success", title: "Retry Berhasil", message: "Pesan terkirim ke Telegram." });
    } else {
      showToast({ type: "error", title: "Retry Gagal", message: json.error });
    }
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Config Form */}
        <div className="lg:col-span-5 card p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-navy-900">Konfigurasi Telegram Bot</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bot Token disimpan aman pada environment variable server (<code>TELEGRAM_BOT_TOKEN</code>).
            </p>
          </div>

          <div
            className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
              config?.botProfile?.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            {config?.botProfile?.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            )}
            <div>
              <p className="font-bold">
                Status Bot:{" "}
                {config?.botProfile?.ok
                  ? `Terhubung (@${config.botProfile.bot?.username})`
                  : config?.botConfigured
                  ? "Gagal Terhubung"
                  : "Token Belum Diset di .env"}
              </p>
              {config?.botProfile?.error && (
                <p className="mt-0.5">{config.botProfile.error}</p>
              )}
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="label-field">Nama Bot Display</label>
              <input
                value={form.botName}
                onChange={(e) => setForm({ ...form, botName: e.target.value })}
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">Chat ID Grup Pusat Telegram</label>
              <input
                value={form.defaultChatId}
                onChange={(e) => setForm({ ...form, defaultChatId: e.target.value })}
                placeholder="-100xxxxxxxxxx"
                className="input-field font-mono"
              />
            </div>

            <div className="space-y-2.5 pt-1 text-xs font-medium text-slate-700">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isEnabled}
                  onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })}
                />
                <span>Aktifkan Pengiriman Notifikasi Telegram</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.notifyCheckIn}
                  onChange={(e) => setForm({ ...form, notifyCheckIn: e.target.checked })}
                />
                <span>Kirim Notifikasi Absen Masuk</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.notifyCheckOut}
                  onChange={(e) => setForm({ ...form, notifyCheckOut: e.target.checked })}
                />
                <span>Kirim Notifikasi Absen Pulang</span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
              <button type="submit" disabled={saving} className="btn-primary text-xs">
                {saving ? "Menyimpan..." : "Simpan Pengaturan"}
              </button>
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="btn-secondary text-xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{testing ? "Mengirim..." : "Test Notification"}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Notification Logs */}
        <div className="lg:col-span-7 card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-navy-900">Riwayat Pengiriman Notifikasi</h3>
            <button type="button" onClick={loadData} className="btn-secondary py-1.5 px-3 text-xs">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="table-th">Waktu (WIB)</th>
                  <th className="table-th">Jenis</th>
                  <th className="table-th">Chat ID</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-sm text-slate-400">
                      Memuat riwayat notifikasi...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-sm text-slate-400">
                      Belum ada riwayat notifikasi Telegram.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="table-td font-mono text-xs">
                        {new Date(log.createdAt).toLocaleString("id-ID", {
                          timeZone: "Asia/Jakarta",
                        })}
                      </td>
                      <td className="table-td text-xs font-semibold">{log.type}</td>
                      <td className="table-td font-mono text-xs">{log.chatId || "-"}</td>
                      <td className="table-td">
                        {log.status === "SENT" ? (
                          <span className="badge-hadir">
                            <CheckCircle2 className="w-3 h-3" /> Terkirim
                          </span>
                        ) : (
                          <span className="badge-tidak-hadir" title={log.lastError || ""}>
                            <XCircle className="w-3 h-3" /> {log.status}
                          </span>
                        )}
                        {log.lastError && log.status !== "SENT" && (
                          <p className="text-[11px] text-rose-600 mt-0.5 max-w-[200px] truncate">
                            {log.lastError}
                          </p>
                        )}
                      </td>
                      <td className="table-td text-right">
                        {log.status !== "SENT" && (
                          <button
                            type="button"
                            onClick={() => handleRetry(log.id)}
                            className="btn-secondary py-1 px-2.5 text-xs"
                          >
                            Retry
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
