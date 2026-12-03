"use client";

import { useState, useEffect, useCallback } from "react";
import { Settings, Clock, Calendar, Plus, Trash2, Save } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

export default function PengaturanClient() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [holidayForm, setHolidayForm] = useState({ date: "", name: "" });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/pengaturan", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setSettings(d.settings || []);
        setSchedules(d.schedules || []);
        setHolidays(d.holidays || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/pengaturan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      if (res.ok) {
        showToast({ type: "success", title: "Tersimpan", message: "Pengaturan sistem diperbarui." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchedule = async (sch) => {
    const res = await fetch("/api/pengaturan", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schedule: sch }),
    });
    if (res.ok) {
      showToast({ type: "success", title: "Jadwal Diperbarui", message: sch.name });
      loadData();
    }
  };

  const handleAddHoliday = async (e) => {
    e.preventDefault();
    const res = await fetch("/api/pengaturan/holidays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(holidayForm),
    });
    if (res.ok) {
      showToast({ type: "success", title: "Hari Libur Ditambahkan", message: holidayForm.name });
      setHolidayForm({ date: "", name: "" });
      loadData();
    }
  };

  const handleDeleteHoliday = async (id) => {
    const res = await fetch(`/api/pengaturan/holidays?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast({ type: "info", title: "Dihapus", message: "Hari libur dihapus." });
      loadData();
    }
  };

  if (loading) {
    return <div className="card p-8 text-center text-sm text-slate-400">Memuat pengaturan...</div>;
  }

  return (
    <div className="space-y-6">
      {/* System Parameters */}
      <div className="card p-6">
        <div className="flex items-center gap-2.5 mb-5">
          <Settings className="w-5 h-5 text-emerald-600" />
          <div>
            <h2 className="text-base font-bold text-navy-900">Parameter Global Sistem</h2>
            <p className="text-xs text-slate-500">
              Konfigurasi ambang akurasi GPS, validitas QR, dan keamanan sesi.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveSettings} className="grid sm:grid-cols-2 gap-4">
          {settings.map((item, idx) => (
            <div key={item.key}>
              <label className="label-field">{item.description || item.key}</label>
              <input
                value={item.value}
                onChange={(e) => {
                  const next = [...settings];
                  next[idx] = { ...item, value: e.target.value };
                  setSettings(next);
                }}
                className="input-field"
              />
            </div>
          ))}
          <div className="sm:col-span-2 flex justify-end pt-3 border-t border-slate-100">
            <button type="submit" disabled={saving} className="btn-primary text-xs">
              <Save className="w-4 h-4" />
              <span>{saving ? "Menyimpan..." : "Simpan Parameter Sistem"}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Work Schedule */}
      <div className="card p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Clock className="w-5 h-5 text-emerald-600" />
          <div>
            <h2 className="text-base font-bold text-navy-900">Jadwal Kerja & Batas Keterlambatan</h2>
            <p className="text-xs text-slate-500">Zona waktu resmi: Asia/Jakarta (WIB).</p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {[
            { name: "Shift Pagi", time: "06.30 - 13.30", detail: "Masuk sebelum pukul 11.00" },
            { name: "Shift Siang", time: "11.00 - 18.00", detail: "Masuk mulai pukul 11.00" },
            { name: "Sabtu & Minggu", time: "06.30 - 17.30", detail: "Pegawai dapat dikonfirmasi libur" },
          ].map((item) => (
            <div key={item.name} className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold text-emerald-700">{item.name}</p>
              <p className="mt-2 text-lg font-bold font-mono text-navy-900">{item.time}</p>
              <p className="mt-1 text-xs text-slate-500">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Holidays */}
      <div className="card p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Calendar className="w-5 h-5 text-emerald-600" />
          <div>
            <h2 className="text-base font-bold text-navy-900">Daftar Hari Libur</h2>
            <p className="text-xs text-slate-500">
              Pada tanggal libur, pegawai mengonfirmasi status libur saat absensi tanpa validasi jarak GPS.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddHoliday} className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="label-field">Tanggal</label>
            <input
              type="date"
              required
              value={holidayForm.date}
              onChange={(e) => setHolidayForm({ ...holidayForm, date: e.target.value })}
              className="input-field py-2 text-xs"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="label-field">Nama Hari Libur</label>
            <input
              required
              value={holidayForm.name}
              onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
              placeholder="Contoh: Hari Raya Idul Fitri"
              className="input-field py-2 text-xs"
            />
          </div>
          <button type="submit" className="btn-primary py-2 text-xs">
            <Plus className="w-4 h-4" />
            <span>Tambah</span>
          </button>
        </form>

        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
          {holidays.length === 0 ? (
            <p className="p-4 text-xs text-slate-400 text-center">Belum ada hari libur terdaftar.</p>
          ) : (
            holidays.map((h) => (
              <div key={h.id} className="px-4 py-3 flex items-center justify-between text-xs bg-white">
                <div>
                  <span className="font-mono font-bold text-navy-900 mr-3">{h.date}</span>
                  <span className="font-medium text-slate-700">{h.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteHoliday(h.id)}
                  className="text-rose-500 hover:text-rose-700 p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
