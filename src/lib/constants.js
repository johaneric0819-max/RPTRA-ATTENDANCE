export const ROLE_LABELS = {
  SUPER_ADMIN: "Super Admin",
  ADMIN_RPTRA: "Admin RPTRA",
  KOORDINATOR_PJLP: "Koordinator PJLP",
  PEGAWAI_PJLP: "Pegawai PJLP",
};

export const ATTENDANCE_STATUS_META = {
  HADIR: {
    label: "Hadir (Tepat Waktu)",
    shortLabel: "Hadir",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  TERLAMBAT: {
    label: "Terlambat",
    shortLabel: "Terlambat",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    dotClass: "bg-amber-500",
  },
  LIBUR: {
    label: "Hari Libur",
    shortLabel: "Libur",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    dotClass: "bg-sky-500",
  },
  TIDAK_HADIR: {
    label: "Tidak Hadir",
    shortLabel: "Tidak Hadir",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
  IZIN: {
    label: "Izin",
    shortLabel: "Izin",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    dotClass: "bg-sky-500",
  },
  SAKIT: {
    label: "Sakit",
    shortLabel: "Sakit",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
    dotClass: "bg-purple-500",
  },
  CUTI: {
    label: "Cuti",
    shortLabel: "Cuti",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    dotClass: "bg-slate-500",
  },
};

export const LOCATION_STATUS_META = {
  VALID: {
    label: "GPS Valid",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  OFFSITE: {
    label: "Dinas Luar",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  OUT_OF_RADIUS: {
    label: "Di Luar Radius",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  LOW_ACCURACY: {
    label: "Akurasi Rendah",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  SUSPICIOUS: {
    label: "Peringatan GPS",
    badgeClass: "bg-red-50 text-red-700 border-red-300",
  },
  CORRECTED: {
    label: "Dikoreksi Admin",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
};

export const SIDEBAR_NAV_ITEMS = [
  {
    key: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    icon: "LayoutDashboard",
    roles: ["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP", "PEGAWAI_PJLP"],
  },
  {
    key: "absensi",
    label: "Absensi Saya",
    href: "/absensi",
    icon: "QrCode",
    roles: ["PEGAWAI_PJLP", "KOORDINATOR_PJLP", "ADMIN_RPTRA", "SUPER_ADMIN"],
  },
  {
    key: "dinas-luar",
    label: "Dinas Luar",
    href: "/dinas-luar",
    icon: "MapPin",
    roles: ["PEGAWAI_PJLP"],
  },
  {
    key: "cuti",
    label: "Pengajuan Cuti",
    href: "/cuti",
    icon: "CalendarDays",
    roles: ["PEGAWAI_PJLP"],
  },
  {
    key: "pegawai",
    label: "Data Pegawai",
    href: "/pegawai",
    icon: "Users",
    roles: ["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"],
  },
  {
    key: "monitoring",
    label: "Monitoring Absensi",
    href: "/monitoring",
    icon: "MonitorCheck",
    roles: ["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"],
  },
  {
    key: "riwayat",
    label: "Riwayat Absensi",
    href: "/riwayat",
    icon: "CalendarDays",
    roles: ["PEGAWAI_PJLP", "KOORDINATOR_PJLP", "ADMIN_RPTRA", "SUPER_ADMIN"],
  },
  {
    key: "rptra",
    label: "Lokasi RPTRA",
    href: "/rptra",
    icon: "MapPin",
    roles: ["SUPER_ADMIN", "ADMIN_RPTRA"],
  },
  {
    key: "qr-code",
    label: "QR Code",
    href: "/qr-code",
    icon: "ScanLine",
    roles: ["SUPER_ADMIN", "ADMIN_RPTRA"],
  },
  {
    key: "rekapitulasi",
    label: "Rekapitulasi",
    href: "/rekapitulasi",
    icon: "BarChart3",
    roles: ["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"],
  },
  {
    key: "laporan",
    label: "Laporan Excel",
    href: "/laporan",
    icon: "FileSpreadsheet",
    roles: ["SUPER_ADMIN", "ADMIN_RPTRA"],
  },
  {
    key: "telegram",
    label: "Notifikasi Telegram",
    href: "/telegram",
    icon: "Send",
    roles: ["SUPER_ADMIN"],
  },
  {
    key: "pengguna",
    label: "Manajemen Pengguna",
    href: "/pengguna",
    icon: "ShieldCheck",
    roles: ["SUPER_ADMIN"],
  },
  {
    key: "audit-log",
    label: "Audit Log",
    href: "/audit-log",
    icon: "History",
    roles: ["SUPER_ADMIN"],
  },
  {
    key: "pengaturan",
    label: "Pengaturan",
    href: "/pengaturan",
    icon: "Settings",
    roles: ["SUPER_ADMIN"],
  },
];

export function getNavItemsForRole(role) {
  return SIDEBAR_NAV_ITEMS.filter((item) => item.roles.includes(role));
}
