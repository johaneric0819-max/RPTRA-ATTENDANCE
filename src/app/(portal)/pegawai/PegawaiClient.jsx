"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Users,
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  Upload,
  Download,
  KeyRound,
  X,
  Building2,
  Camera,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";

export default function PegawaiClient({ user }) {
  const { showToast } = useToast();
  const canEdit = ["SUPER_ADMIN", "ADMIN_RPTRA"].includes(user.role);
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  const [employees, setEmployees] = useState([]);
  const [rptraList, setRptraList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [rptraId, setRptraId] = useState("");
  const [statusFilter, setStatusFilter] = useState("AKTIF");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Modals
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [detailEmployee, setDetailEmployee] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoUploading, setPhotoUploading] = useState(false);

  const [form, setForm] = useState({
    fullName: "",
    employeeCode: "",
    nik: "",
    phone: "",
    email: "",
    address: "",
    gender: "",
    position: "Pengelola RPTRA",
    rptraId: user.rptraId || "",
    username: "",
    password: "",
    newPassword: "",
    status: "AKTIF",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "15",
        status: statusFilter,
      });
      if (search) params.set("search", search);
      if (rptraId) params.set("rptraId", rptraId);

      const [empRes, rptraRes] = await Promise.all([
        fetch(`/api/pegawai?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/rptra", { cache: "no-store" }),
      ]);
      if (empRes.ok) {
        const d = await empRes.json();
        setEmployees(d.employees || []);
        setPagination(d.pagination || { total: 0, totalPages: 1 });
      }
      if (rptraRes.ok) {
        const rd = await rptraRes.json();
        setRptraList(rd.rptraList || []);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, rptraId, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddModal = () => {
    setEditingEmployee(null);
    setPhotoFile(null);
    setPhotoPreview("");
    setForm({
      fullName: "",
      employeeCode: "",
      nik: "",
      phone: "",
      email: "",
      address: "",
      gender: "",
      position: "Pengelola RPTRA",
      rptraId: user.rptraId || rptraList[0]?.id || "",
      username: "",
      password: "",
      newPassword: "",
      status: "AKTIF",
    });
    setShowFormModal(true);
  };

  const openEditModal = (emp) => {
    setEditingEmployee(emp);
    setPhotoFile(null);
    setPhotoPreview(emp.photoUrl || "");
    setForm({
      fullName: emp.fullName,
      employeeCode: emp.employeeCode || "",
      nik: emp.nik,
      phone: emp.phone || "",
      email: emp.email || "",
      address: emp.address || "",
      gender: emp.gender || "",
      position: emp.position || "Pengelola RPTRA",
      rptraId: emp.rptraId,
      username: emp.user?.username || "",
      password: "",
      newPassword: "",
      status: emp.status,
    });
    setShowFormModal(true);
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const uploadPhoto = async () => {
    if (!editingEmployee || !photoFile) return;
    setPhotoUploading(true);
    try {
      const formData = new FormData();
      formData.append("photo", photoFile);
      const res = await fetch(`/api/pegawai/${editingEmployee.id}/photo`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({ type: "error", title: "Gagal Mengunggah Foto", message: json.error });
        return;
      }
      setPhotoFile(null);
      setPhotoPreview(json.photoUrl || "");
      setEditingEmployee((current) => ({ ...current, photoUrl: json.photoUrl }));
      showToast({ type: "success", title: "Foto Diperbarui", message: "Foto profil pegawai berhasil disimpan." });
      loadData();
    } finally {
      setPhotoUploading(false);
    }
  };

  const removePhoto = async () => {
    if (!editingEmployee) return;
    setPhotoUploading(true);
    try {
      const res = await fetch(`/api/pegawai/${editingEmployee.id}/photo`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({ type: "error", title: "Gagal Menghapus Foto", message: json.error });
        return;
      }
      setPhotoFile(null);
      setPhotoPreview("");
      setEditingEmployee((current) => ({ ...current, photoUrl: null }));
      showToast({ type: "success", title: "Foto Dihapus", message: "Foto profil pegawai telah dihapus." });
      loadData();
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingEmployee ? `/api/pegawai/${editingEmployee.id}` : "/api/pegawai";
      const method = editingEmployee ? "PUT" : "POST";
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
        title: editingEmployee ? "Pegawai Diperbarui" : "Pegawai Ditambahkan",
        message: `Data ${form.fullName} berhasil disimpan.`,
      });
      setShowFormModal(false);
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (emp) => {
    if (!confirm(`Nonaktifkan pegawai ${emp.fullName}? Akun tidak akan bisa login.`)) return;
    const res = await fetch(`/api/pegawai/${emp.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast({ type: "warning", title: "Pegawai Dinonaktifkan", message: emp.fullName });
      loadData();
    } else {
      const j = await res.json();
      showToast({ type: "error", title: "Gagal", message: j.error });
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (!importFile) return;
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", importFile);
      const res = await fetch("/api/pegawai/import", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        showToast({ type: "error", title: "Import Gagal", message: json.error });
        return;
      }
      showToast({
        type: "success",
        title: "Import Selesai",
        message: `${json.imported} pegawai berhasil diimpor, ${json.skipped} dilewati.`,
      });
      setShowImportModal(false);
      setImportFile(null);
      loadData();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, NIK, atau no. HP..."
              className="input-field pl-10 py-2"
            />
          </div>

          {isSuperAdmin && (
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

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="input-field py-2 w-auto"
          >
            <option value="AKTIF">Status: Aktif</option>
            <option value="NONAKTIF">Status: Nonaktif</option>
          </select>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="btn-secondary py-2 text-xs"
            >
              <Upload className="w-4 h-4" />
              <span>Import Excel</span>
            </button>
            <button type="button" onClick={openAddModal} className="btn-primary py-2 text-xs">
              <Plus className="w-4 h-4" />
              <span>Tambah Pegawai</span>
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600" />
            <span className="text-sm font-bold text-navy-900">
              Daftar Pegawai PJLP ({pagination.total})
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="table-th">Nama Pegawai</th>
                <th className="table-th">ID Pegawai</th>
                <th className="table-th">NIK</th>
                <th className="table-th">Jabatan</th>
                <th className="table-th">RPTRA</th>
                <th className="table-th">Username</th>
                <th className="table-th">Status</th>
                <th className="table-th text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-slate-400">
                    Memuat data pegawai...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-slate-400">
                    Tidak ada data pegawai sesuai filter.
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="table-td">
                      <div className="flex items-center gap-2.5">
                        {emp.photoUrl ? (
                          <img
                            src={emp.photoUrl}
                            alt={`Foto ${emp.fullName}`}
                            className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-navy-900/10 text-navy-900 flex items-center justify-center text-xs font-bold shrink-0">
                            {emp.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-navy-900">{emp.fullName}</p>
                          <p className="text-xs text-slate-500">{emp.phone || "-"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td font-mono text-xs">{emp.employeeCode || "-"}</td>
                    <td className="table-td font-mono text-xs">{emp.nik}</td>
                    <td className="table-td text-xs">{emp.position}</td>
                    <td className="table-td text-xs">
                      <span className="inline-flex items-center gap-1 text-slate-700">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        {emp.rptra?.name}
                      </span>
                    </td>
                    <td className="table-td font-mono text-xs text-slate-600">
                      {emp.user?.username}
                    </td>
                    <td className="table-td">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                          emp.status === "AKTIF"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {emp.status}
                      </span>
                    </td>
                    <td className="table-td text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailEmployee(emp)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-navy-900"
                          title="Detail Pegawai"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-navy-900"
                            title="Edit / Reset Password"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {isSuperAdmin && emp.status === "AKTIF" && (
                          <button
                            type="button"
                            onClick={() => handleDeactivate(emp)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                            title="Nonaktifkan Pegawai"
                          >
                            <Trash2 className="w-4 h-4" />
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

        {/* Pagination */}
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

      {/* Add/Edit Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-navy-900">
                {editingEmployee ? "Edit Data Pegawai PJLP" : "Tambah Pegawai PJLP Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 grid sm:grid-cols-2 gap-4">
              {editingEmployee && (
                <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  {photoPreview ? (
                    <img
                      src={photoPreview}
                      alt={`Foto ${editingEmployee.fullName}`}
                      className="h-20 w-20 rounded-full object-cover border-4 border-white shadow-sm"
                    />
                  ) : (
                    <div className="h-20 w-20 rounded-full bg-navy-900/10 text-navy-900 flex items-center justify-center text-lg font-bold border-4 border-white shadow-sm">
                      {editingEmployee.fullName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-navy-900">Foto Profil</p>
                    <p className="mt-1 text-xs text-slate-500">
                      JPG, PNG, atau WebP. Maksimal 3 MB.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <label className="btn-secondary cursor-pointer py-2 text-xs">
                        <Camera className="w-4 h-4" />
                        <span>Pilih Foto</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={handlePhotoSelect}
                        />
                      </label>
                      {photoFile && (
                        <button
                          type="button"
                          onClick={uploadPhoto}
                          disabled={photoUploading}
                          className="btn-primary py-2 text-xs"
                        >
                          {photoUploading ? "Mengunggah..." : "Simpan Foto"}
                        </button>
                      )}
                      {photoPreview && (
                        <button
                          type="button"
                          onClick={removePhoto}
                          disabled={photoUploading}
                          className="btn-secondary py-2 text-xs text-rose-600"
                        >
                          Hapus Foto
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
              <div>
                <label className="label-field">Nama Lengkap *</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-field">ID Pegawai</label>
                <input
                  value={form.employeeCode}
                  onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                  className="input-field font-mono"
                />
              </div>
              <div>
                <label className="label-field">NIK *</label>
                <input
                  required
                  disabled={Boolean(editingEmployee)}
                  value={form.nik}
                  onChange={(e) => setForm({ ...form, nik: e.target.value })}
                  className="input-field font-mono"
                />
              </div>
              <div>
                <label className="label-field">Nomor HP</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="input-field"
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
                <label className="label-field">Jenis Kelamin</label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="input-field"
                >
                  <option value="">Belum diisi</option>
                  <option value="LAKI_LAKI">Laki-laki</option>
                  <option value="PEREMPUAN">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="label-field">Jabatan</label>
                <input
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-field">Lokasi RPTRA *</label>
                <select
                  required
                  disabled={!isSuperAdmin}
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
              <div>
                <label className="label-field">Status Pegawai</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="input-field"
                >
                  <option value="AKTIF">AKTIF</option>
                  <option value="NONAKTIF">NONAKTIF</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label-field">Alamat Lengkap</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="input-field"
                />
              </div>

              {!editingEmployee ? (
                <>
                  <div>
                    <label className="label-field">Username Login *</label>
                    <input
                      required
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                      className="input-field font-mono"
                    />
                  </div>
                  <div>
                    <label className="label-field">Password Awal *</label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="input-field"
                    />
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                  <label className="label-field flex items-center gap-1.5 text-amber-800">
                    <KeyRound className="w-3.5 h-3.5" />
                    Reset Password (Opsional — isi jika ingin mengubah password pegawai)
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    value={form.newPassword}
                    onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                    placeholder="Biarkan kosong jika tidak ingin mengubah password"
                    className="input-field mt-1"
                  />
                </div>
              )}

              <div className="sm:col-span-2 flex justify-end gap-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="btn-secondary"
                >
                  Batal
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Menyimpan..." : "Simpan Data Pegawai"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailEmployee && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-navy-900">Detail Profil Pegawai</h3>
              <button
                type="button"
                onClick={() => setDetailEmployee(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center gap-3">
              {detailEmployee.photoUrl ? (
                <img
                  src={detailEmployee.photoUrl}
                  alt={`Foto ${detailEmployee.fullName}`}
                  className="h-16 w-16 rounded-full object-cover border-4 border-slate-100"
                />
              ) : (
                <div className="h-16 w-16 rounded-full bg-navy-900/10 text-navy-900 flex items-center justify-center text-sm font-bold border-4 border-slate-100">
                  {detailEmployee.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <p className="font-bold text-navy-900">{detailEmployee.fullName}</p>
                <p className="mt-0.5 text-xs text-slate-500">{detailEmployee.position}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-400">Nama Lengkap</p>
                <p className="font-semibold text-navy-900 mt-0.5">{detailEmployee.fullName}</p>
              </div>
              <div>
                <p className="text-slate-400">NIK</p>
                <p className="font-mono font-semibold text-navy-900 mt-0.5">{detailEmployee.nik}</p>
              </div>
              <div>
                <p className="text-slate-400">ID Pegawai</p>
                <p className="font-mono font-semibold text-navy-900 mt-0.5">{detailEmployee.employeeCode || "-"}</p>
              </div>
              <div>
                <p className="text-slate-400">RPTRA Penempatan</p>
                <p className="font-semibold mt-0.5">{detailEmployee.rptra?.name}</p>
              </div>
              <div>
                <p className="text-slate-400">Jabatan</p>
                <p className="font-semibold mt-0.5">{detailEmployee.position}</p>
              </div>
              <div>
                <p className="text-slate-400">Nomor HP</p>
                <p className="font-semibold mt-0.5">{detailEmployee.phone || "-"}</p>
              </div>
              <div>
                <p className="text-slate-400">Email</p>
                <p className="font-semibold mt-0.5">{detailEmployee.email || "-"}</p>
              </div>
              <div>
                <p className="text-slate-400">Username</p>
                <p className="font-mono font-semibold mt-0.5">{detailEmployee.user?.username}</p>
              </div>
              <div>
                <p className="text-slate-400">Status</p>
                <p className="font-semibold mt-0.5">{detailEmployee.status}</p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-400">Alamat</p>
                <p className="font-semibold mt-0.5">{detailEmployee.address || "-"}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Excel Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-navy-900">Import Pegawai dari Excel</h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Unduh template Excel terlebih dahulu agar format kolom (Nama, NIK, Kode RPTRA,
              Username, Password) sesuai dengan standar sistem.
            </p>

            <a
              href="/api/pegawai/import"
              className="btn-secondary w-full justify-center text-xs"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Template Excel (.xlsx)</span>
            </a>

            <form onSubmit={handleImport} className="space-y-4 pt-2 border-t border-slate-100">
              <div>
                <label className="label-field">Pilih File Excel (.xlsx)</label>
                <input
                  type="file"
                  accept=".xlsx"
                  required
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  className="input-field text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="btn-secondary text-xs"
                >
                  Batal
                </button>
                <button type="submit" disabled={importing} className="btn-primary text-xs">
                  {importing ? "Mengimpor..." : "Mulai Import"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
