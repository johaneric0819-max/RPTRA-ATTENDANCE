"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  UserRound,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login gagal. Periksa kembali kredensial Anda.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Coba beberapa saat lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative flex min-h-[100svh] items-center justify-center overflow-hidden bg-[#F3F6F3] px-4 py-8 sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.42]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 12% 18%, rgba(16,185,129,.12), transparent 20rem), radial-gradient(circle at 88% 82%, rgba(20,184,166,.10), transparent 18rem)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[-3rem] top-[-3rem] h-32 w-32 rounded-full border border-emerald-700/[0.07]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[-4.5rem] right-[-4.5rem] h-44 w-44 rounded-full border border-teal-700/[0.07]"
      />

      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-[440px]"
        aria-labelledby="login-heading"
      >
        <div className="mb-7 flex items-center justify-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-emerald-700/10 bg-emerald-600 text-white shadow-[0_10px_24px_-12px_rgba(5,150,105,.75)]">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <div>
            <p className="text-[13px] font-bold tracking-[0.16em] text-slate-900">
              ABSENSI PJLP
            </p>
            <p className="mt-0.5 text-[9px] font-bold tracking-[0.24em] text-emerald-700">
              RPTRA
            </p>
          </div>
        </div>

        <div className="rounded-[24px] border border-slate-200/90 bg-white px-5 py-6 shadow-[0_24px_60px_-32px_rgba(15,23,42,.28)] sm:px-8 sm:py-8">
          <div className="mb-7">
            <p className="mb-2 text-xs font-semibold text-emerald-700">
              Area login
            </p>
            <h1
              id="login-heading"
              className="text-[28px] font-bold leading-tight tracking-[-0.035em] text-slate-950 sm:text-[32px]"
            >
              Selamat datang kembali
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Masuk untuk mengelola kehadiran dan aktivitas RPTRA.
            </p>
          </div>

          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-5 text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="username" className="label-field">
                Username
              </label>
              <div className="relative">
                <UserRound
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username"
                  className="input-field h-12 pl-10 focus:border-emerald-500 focus:ring-emerald-500/10"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="text-xs font-semibold text-slate-600">
                  Password
                </label>
                <Link
                  href="/lupa-password"
                  className="text-xs font-semibold text-emerald-700 underline-offset-4 transition-colors hover:text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                >
                  Lupa password?
                </Link>
              </div>
              <div className="relative">
                <LockKeyhole
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="input-field h-12 pl-10 pr-12 focus:border-emerald-500 focus:ring-emerald-500/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="group flex h-12 w-full items-center justify-between rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-[0_12px_24px_-14px_rgba(4,120,87,.9)] transition-all hover:bg-emerald-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="flex items-center gap-2">
                {loading && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"
                  />
                )}
                {loading ? "Memverifikasi akun..." : "Masuk ke Dashboard"}
              </span>
              {!loading && (
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                />
              )}
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2.5 border-t border-slate-100 pt-5 text-xs leading-5 text-slate-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <p>Data login dan aktivitas Anda dilindungi oleh sistem keamanan absensi.</p>
          </div>
        </div>

        <p className="mt-5 text-center text-[11px] text-slate-400">
          Sistem Absensi Terintegrasi PJLP RPTRA
        </p>
      </motion.section>
    </main>
  );
}
