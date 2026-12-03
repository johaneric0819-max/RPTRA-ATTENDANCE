"use client";

import { useState, useEffect, useCallback } from "react";
import { ShieldCheck, Plus, KeyRound, Unlock, Power, X } from "lucide-react";
import { ROLE_LABELS } from "@/lib/constants";
import { useToast } from "@/components/ToastProvider";

export default function PenggunaClient() {
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [rptraList, setRptraList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    roleCode: "ADMIN_RPTRA",
    rptraId: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/pengguna", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setUsers(d.users || []);
        setRptraList(d.rptraList || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/pengguna", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({ type: "error", title: "Gagal", message: json.error });
        return;
      }
      showToast({ type: "success", title: "Pengguna Dibuat", message: form.username });
      setShowAdd(false);
      setForm({ username: "", email: "", password: "", roleCode: "ADMIN_RPTRA", rptraId: "" });
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const updateUser = async (id, payload, msg) => {
    const res = await fetch(`/api/pengguna/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      showToast({ type: "success", title: "Berhasil", message: msg });
      loadData();
    } else {
      const j = await res.json();
      showToast({ type: "error", title: "Gagal", message: j.error });
    }
  };

  return (
    <div className="space-y-6">
      <div className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <div>
            <h2 className="text-base font-bold text-navy-900">Manajemen Akun & Hak Akses</h2>
            <p className="text-xs text-slate-500">
              Kelola akun Super Admin, Admin RPTRA, Koordinator PJLP, dan status sesi pengguna.
            </p>
          </div>
        </div>
        <button type="button" onClick={() => setShowAdd(true)} className="btn-primary text-xs">
          <Plus className="w-4 h-4" />
          <span>Tambah Akun Pengelola</span>
        </button>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="table-th">Username</th>
                <th className="table-th">Nama / Profil</th>
                <th className="table-th">Role</th>
                <th className="table-th">RPTRA Scope</th>
                <th className="table-th">Status</th>
                <th className="table-th">Login Terakhir</th>
                <th className="table-th text-right">Aksi Keamanan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-sm text-slate-400">
                    Memuat akun pengguna...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="table-td font-mono text-xs font-bold text-navy-900">
                      {u.username}
                    </td>
                    <td className="table-td text-xs">
                      {u.employee?.fullName || u.email || "-"}
                    </td>
                    <td className="table-td">
                      <span className="rounded-full bg-navy-900/5 border border-navy-900/10 px-2.5 py-0.5 text-xs font-semibold text-navy-900">
                        {ROLE_LABELS[u.role?.code] || u.role?.code}
                      </span>
                    </td>
                    <td className="table-td text-xs">
                      {u.rptra?.name || u.employee?.rptra?.name || "Semua RPTRA"}
                    </td>
                    <td className="table-td">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                          u.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                        }`}
                      >
                        {u.isActive ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="table-td font-mono text-xs text-slate-500">
                      {u.lastLoginAt
                        ? new Date(u.lastLoginAt).toLocaleString("id-ID", {
                            timeZone: "Asia/Jakarta",
                          })
                        : "-"}
                    </td>
                    <td className="table-td text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {u.lockedUntil && new Date(u.lockedUntil) > new Date() && (
                          <button
                            type="button"
                            onClick={() =>
                              updateUser(u.id, { unlockAccount: true }, "Kunci login dibuka.")
                            }
                            className="btn-secondary py-1 px-2 text-xs"
                            title="Buka Kunci Login"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const pwd = prompt(`Masukkan password baru untuk ${u.username} (min 6 karakter):`);
                            if (pwd && pwd.length >= 6) {
                              updateUser(u.id, { newPassword: pwd }, "Password berhasil direset.");
                            }
                          }}
                          className="btn-secondary py-1 px-2 text-xs"
                          title="Reset Password"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateUser(
                              u.id,
                              { isActive: !u.isActive },
                              u.isActive ? "Akun dinonaktifkan." : "Akun diaktifkan."
                            )
                          }
                          className="btn-secondary py-1 px-2 text-xs"
                          title={u.isActive ? "Nonaktifkan" : "Aktifkan"}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-navy-900">Tambah Akun Pengelola</h3>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label className="label-field">Username *</label>
                <input
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="input-field font-mono"
                />
              </div>
              <div>
                <label className="label-field">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-field">Password *</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-field">Role *</label>
                <select
                  value={form.roleCode}
                  onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
                  className="input-field"
                >
                  <option value="SUPER_ADMIN">Super Admin</option>
                  <option value="ADMIN_RPTRA">Admin RPTRA</option>
                  <option value="KOORDINATOR_PJLP">Koordinator PJLP</option>
                </select>
              </div>
              {form.roleCode !== "SUPER_ADMIN" && (
                <div>
                  <label className="label-field">RPTRA Binaan *</label>
                  <select
                    required
                    value={form.rptraId}
                    onChange={(e) => setForm({ ...form, rptraId: e.target.value })}
                    className="input-field"
                  >
                    <option value="">Pilih RPTRA</option>
                    {rptraList.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Menyimpan..." : "Buat Akun"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
