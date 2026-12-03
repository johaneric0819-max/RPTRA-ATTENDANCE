"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  QrCode,
  Users,
  MonitorCheck,
  CalendarDays,
  MapPin,
  ScanLine,
  BarChart3,
  FileSpreadsheet,
  Send,
  ShieldCheck,
  History,
  Settings,
  LogOut,
  Menu,
  X,
  Clock,
  ChevronRight,
  Building2,
} from "lucide-react";
import { getNavItemsForRole, ROLE_LABELS } from "@/lib/constants";
import { ToastProvider } from "./ToastProvider";

const ICON_MAP = {
  LayoutDashboard,
  QrCode,
  Users,
  MonitorCheck,
  CalendarDays,
  MapPin,
  ScanLine,
  BarChart3,
  FileSpreadsheet,
  Send,
  ShieldCheck,
  History,
  Settings,
};

function LiveWibClock() {
  const [nowText, setNowText] = useState("");
  const [dateText, setDateText] = useState("");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setNowText(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(now)
      );
      setDateText(
        new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          weekday: "short",
          day: "2-digit",
          month: "short",
          year: "numeric",
        }).format(now)
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!nowText) return null;

  return (
    <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5">
      <Clock className="w-4 h-4 text-emerald-600" />
      <div className="text-right leading-tight">
        <p className="text-xs font-mono font-semibold text-navy-900 tabular-nums">
          {nowText} WIB
        </p>
        <p className="text-[11px] text-slate-500">{dateText}</p>
      </div>
    </div>
  );
}

export default function AppShell({ user, children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = getNavItemsForRole(user.role);
  const activeItem = navItems.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const SidebarContent = ({ onNavigate }) => (
    <div className="flex h-full flex-col bg-navy-950 text-slate-200">
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400">
          <QrCode className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-tight text-white truncate">
            ABSENSI PJLP
          </p>
          <p className="text-[10px] font-semibold tracking-widest text-emerald-400 uppercase">
            RPTRA · DKI JAKARTA
          </p>
        </div>
      </div>

      {/* User Summary Pill */}
      <div className="px-4 py-3.5 border-b border-white/10">
        <div className="rounded-xl bg-navy-900/90 border border-white/10 p-3">
          <div className="flex items-center gap-2.5">
            {user.photoUrl ? (
              <img
                src={user.photoUrl}
                alt={`Foto ${user.fullName || user.username}`}
                className="h-9 w-9 shrink-0 rounded-full object-cover border border-emerald-400/30"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold uppercase">
                {(user.fullName || user.username || "U").slice(0, 2)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">
                {user.fullName || user.username}
              </p>
              <p className="text-[11px] text-emerald-400 font-medium truncate">
                {ROLE_LABELS[user.role] || user.role}
              </p>
            </div>
          </div>
          {user.rptraName && (
            <div className="mt-2 pt-2 border-t border-white/10 flex items-center gap-1.5 text-[11px] text-slate-400">
              <Building2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span className="truncate">{user.rptraName}</span>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = ICON_MAP[item.icon] || LayoutDashboard;
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={onNavigate}
              className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "text-white bg-emerald-500/15 border border-emerald-400/25"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 transition-colors ${
                  isActive ? "text-emerald-400" : "text-slate-400 group-hover:text-slate-200"
                }`}
              />
              <span className="flex-1 truncate">{item.label}</span>
              {isActive && <ChevronRight className="w-3.5 h-3.5 text-emerald-400" />}
            </Link>
          );
        })}
      </nav>

      {/* Logout Button */}
      <div className="p-3 border-t border-white/10">
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/10 hover:text-rose-200 transition-colors disabled:opacity-50"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>{loggingOut ? "Keluar..." : "Keluar Sistem"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <ToastProvider>
      <div className="min-h-screen flex bg-slate-50">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
          <SidebarContent />
        </aside>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileOpen(false)}
                className="fixed inset-0 z-40 bg-navy-950/60 backdrop-blur-sm lg:hidden"
              />
              <motion.aside
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
                className="fixed inset-y-0 left-0 z-50 w-72 lg:hidden shadow-2xl"
              >
                <div className="absolute top-3 right-3 z-10">
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-white/10"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <SidebarContent onNavigate={() => setMobileOpen(false)} />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
            <div className="flex items-center justify-between px-4 sm:px-6 lg:px-8 h-16 gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="lg:hidden rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
                  aria-label="Buka menu navigasi"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h1 className="text-base sm:text-lg font-bold text-navy-900 truncate">
                    {activeItem?.label || "Absensi Digital PJLP RPTRA"}
                  </h1>
                  <p className="text-[11px] text-slate-500 hidden sm:block">
                    PRESISI · TERINTEGRASI · TRANSPARAN
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <LiveWibClock />
                <span className="inline-flex items-center rounded-full bg-navy-900/5 border border-navy-900/10 px-3 py-1 text-xs font-semibold text-navy-900">
                  {ROLE_LABELS[user.role] || user.role}
                </span>
              </div>
            </div>
          </header>

          {/* Page Content */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="mx-auto max-w-7xl"
            >
              {children}
            </motion.div>
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
