"use client";

import { useState, useEffect, useCallback } from "react";
import { MapPin, Plus, Edit3, Navigation, Users, QrCode, X, Compass } from "lucide-react";
import MapPreview from "@/components/MapPreview";
import { useToast } from "@/components/ToastProvider";

function calcHaversine(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export default function RptraClient({ user }) {
  const { showToast } = useToast();
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  const [rptraList, setRptraList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRptra, setSelectedRptra] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  // Test coordinate result
  const [testDistance, setTestDistance] = useState(null);

  const [form, setForm] = useState({
    code: "",
    name: "",
    address: "",
    kelurahan: "",
    kecamatan: "",
    latitude: "-6.175392",
    longitude: "106.827153",
    radiusMeters: "50",
    telegramChatId: "",
    isActive: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/rptra", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setRptraList(json.rptraList || []);
        if (!selectedRptra && json.rptraList?.length > 0) {
          setSelectedRptra(json.rptraList[0]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selectedRptra]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      code: "",
      name: "",
      address: "",
      kelurahan: "",
      kecamatan: "",
      latitude: "-6.175392",
      longitude: "106.827153",
      radiusMeters: "50",
      telegramChatId: "",
      isActive: true,
    });
    setShowModal(true);
  };

  const openEdit = (r) => {
    const loc = r.locations?.[0];
    setEditing(r);
    setForm({
      code: r.code,
      name: r.name,
      address: r.address,
      kelurahan: r.kelurahan || "",
      kecamatan: r.kecamatan || "",
      latitude: loc ? String(loc.latitude) : "",
      longitude: loc ? String(loc.longitude) : "",
      radiusMeters: loc ? String(loc.radiusMeters) : "50",
      telegramChatId: r.telegramChatId || "",
      isActive: r.isActive,
    });
    setShowModal(true);
  };

  const fillCurrentGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
        showToast({
          type: "success",
          title: "Koordinat Diambil",
          message: `Akurasi ±${Math.round(pos.coords.accuracy)} meter`,
        });
      },
      () =>
        showToast({
          type: "error",
          title: "Gagal Mengambil GPS",
          message: "Pastikan izin lokasi diaktifkan.",
        }),
      { enableHighAccuracy: true }
    );
  };

  const handleTestRadius = (rptra) => {
    const loc = rptra.locations?.[0];
    if (!loc || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const dist = calcHaversine(
          pos.coords.latitude,
          pos.coords.longitude,
          loc.latitude,
          loc.longitude
        );
        setTestDistance({
          rptraName: rptra.name,
          distance: dist,
          radius: loc.radiusMeters,
          inside: dist <= loc.radiusMeters,
        });
      },
      () =>
        showToast({
          type: "error",
          title: "GPS Gagal",
          message: "Tidak dapat membaca lokasi perangkat saat ini.",
        }),
      { enableHighAccuracy: true }
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/rptra/${editing.id}` : "/api/rptra";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({ type: "error", title: "Gagal Menyimpan", message: json.error });
        return;
      }
      showToast({
        type: "success",
        title: editing ? "RPTRA Diperbarui" : "RPTRA Ditambahkan",
        message: form.name,
      });
      setShowModal(false);
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const activeLoc = selectedRptra?.locations?.[0];

  return (
    <div className="space-y-6">
      <div className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-navy-900">Manajemen Lokasi & Koordinat RPTRA</h2>
          <p className="text-xs text-slate-500">
            Atur titik latitude, longitude, dan radius validasi GPS untuk setiap lokasi RPTRA.
          </p>
        </div>
        {isSuperAdmin && (
          <button type="button" onClick={openAdd} className="btn-primary text-xs">
            <Plus className="w-4 h-4" />
            <span>Tambah Lokasi RPTRA</span>
          </button>
        )}
      </div>

      {testDistance && (
        <div
          className={`rounded-2xl border p-4 text-xs flex items-center justify-between ${
            testDistance.inside
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <span>
            <strong>Uji Jarak ({testDistance.rptraName}):</strong> Posisi Anda berjarak{" "}
            <strong className="font-mono">{testDistance.distance} meter</strong> (Batas radius:{" "}
            {testDistance.radius}m) —{" "}
            {testDistance.inside ? "✓ Masuk Area Absensi" : "✕ Di Luar Radius"}
          </span>
          <button type="button" onClick={() => setTestDistance(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          {loading ? (
            <div className="card p-8 text-center text-sm text-slate-400">Memuat daftar RPTRA...</div>
          ) : (
            rptraList.map((r) => {
              const loc = r.locations?.[0];
              const isSelected = selectedRptra?.id === r.id;
              return (
                <div
                  key={r.id}
                  onClick={() => setSelectedRptra(r)}
                  className={`card p-5 cursor-pointer transition border ${
                    isSelected
                      ? "border-emerald-500 ring-2 ring-emerald-500/15"
                      : "hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-navy-900/5 px-2 py-0.5 text-[11px] font-mono font-bold text-navy-900">
                          {r.code}
                        </span>
                        <h3 className="text-sm font-bold text-navy-900">{r.name}</h3>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{r.address}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTestRadius(r);
                        }}
                        className="btn-secondary py-1.5 px-2.5 text-xs"
                        title="Uji Titik Koordinat dari Lokasi Saya"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>Uji GPS</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(r);
                        }}
                        className="btn-secondary py-1.5 px-2.5 text-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                      {loc ? `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}` : "Belum diset"}
                    </span>
                    {loc && (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                        Radius {loc.radiusMeters}m
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      {r._count?.employees || 0} Pegawai
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <QrCode className="w-3.5 h-3.5 text-slate-400" />
                      {r._count?.qrTokens || 0} Token QR
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="sticky top-24 space-y-4">
            {selectedRptra && activeLoc ? (
              <MapPreview
                latitude={activeLoc.latitude}
                longitude={activeLoc.longitude}
                label={selectedRptra.name}
                radiusMeters={activeLoc.radiusMeters}
                height={360}
              />
            ) : (
              <div className="card p-8 text-center text-xs text-slate-400">
                Pilih lokasi RPTRA untuk melihat peta koordinat.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-xl max-h-[92vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-navy-900">
                {editing ? `Edit ${editing.name}` : "Tambah Lokasi RPTRA Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label-field">Kode RPTRA *</label>
                <input
                  required
                  disabled={Boolean(editing)}
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="RPTRA-KLT"
                  className="input-field font-mono"
                />
              </div>
              <div>
                <label className="label-field">Nama RPTRA *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="input-field"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label-field">Alamat Lengkap *</label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-field">Kelurahan</label>
                <input
                  value={form.kelurahan}
                  onChange={(e) => setForm({ ...form, kelurahan: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-field">Kecamatan</label>
                <input
                  value={form.kecamatan}
                  onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
                  className="input-field"
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-between pt-2">
                <span className="text-xs font-bold text-navy-900">Titik Koordinat GPS</span>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={fillCurrentGps}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Ambil Koordinat Perangkat Ini
                  </button>
                )}
              </div>

              <div>
                <label className="label-field">Latitude *</label>
                <input
                  required
                  disabled={!isSuperAdmin}
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                  className="input-field font-mono"
                />
              </div>
              <div>
                <label className="label-field">Longitude *</label>
                <input
                  required
                  disabled={!isSuperAdmin}
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                  className="input-field font-mono"
                />
              </div>
              <div>
                <label className="label-field">Radius Maksimal (meter) *</label>
                <input
                  type="number"
                  min={10}
                  max={1000}
                  required
                  disabled={!isSuperAdmin}
                  value={form.radiusMeters}
                  onChange={(e) => setForm({ ...form, radiusMeters: e.target.value })}
                  className="input-field font-mono"
                />
              </div>
              <div>
                <label className="label-field">Telegram Chat ID RPTRA (Opsional)</label>
                <input
                  value={form.telegramChatId}
                  onChange={(e) => setForm({ ...form, telegramChatId: e.target.value })}
                  placeholder="-100xxxxxxxxxx"
                  className="input-field font-mono"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-secondary"
                >
                  Batal
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Menyimpan..." : "Simpan Lokasi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
