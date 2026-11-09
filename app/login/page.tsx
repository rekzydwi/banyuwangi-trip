"use client";

import Link from "next/link";
import { useState, Suspense, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";

// ─── Google Icon ──────────────────────────────────────────────────────────────
function GoogleIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

const ERROR_CODE_MAP: Record<string, string> = {
  oauth_not_configured:
    "Login Google belum dikonfigurasi. Silakan masuk dengan email dan password.",
  oauth_cancelled: "Login Google dibatalkan.",
  oauth_invalid_state:
    "Verifikasi keamanan sesi Google gagal. Silakan coba lagi.",
  oauth_params_invalid:
    "Parameter callback Google tidak valid. Silakan coba lagi.",
  oauth_config_incomplete:
    "Konfigurasi Google OAuth belum lengkap. Hubungi administrator.",
  oauth_failed: "Gagal memverifikasi akun Google. Silakan coba lagi.",
  oauth_unverified_email:
    "Email Google belum diverifikasi. Gunakan akun Google dengan email terverifikasi.",
  oauth_admin_forbidden:
    "Akun admin tidak dapat masuk melalui Google. Gunakan email dan password.",
  oauth_suspended:
    "Akun Anda sedang ditangguhkan. Hubungi administrator untuk bantuan.",
  oauth_no_email: "Tidak dapat memperoleh alamat email dari Google.",
};

function resolveErrorMessage(code: string | null): string {
  if (!code) return "";
  return (
    ERROR_CODE_MAP[code] ??
    "Terjadi kendala autentikasi. Silakan coba lagi atau gunakan email dan password."
  );
}

// ─── Form Login (perlu Suspense karena useSearchParams) ──────────────────────
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, loading } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tampilkanPassword, setTampilkanPassword] = useState(false);
  const [sedangMemuat, setSedangMemuat] = useState(false);
  const [googleMemuat, setGoogleMemuat] = useState(false);

  const queryError = searchParams.get("error");
  const [lastSeenErrorParam, setLastSeenErrorParam] = useState(queryError);
  const [pesanError, setPesanError] = useState(() => (queryError ? resolveErrorMessage(queryError) : ""));

  if (lastSeenErrorParam !== queryError) {
    setLastSeenErrorParam(queryError);
    if (queryError) {
      setPesanError(resolveErrorMessage(queryError));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPesanError("");
    setSedangMemuat(true);

    try {
      const { redirectTo } = await login(email.trim(), password);
      router.push(redirectTo);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Login gagal. Silakan coba lagi.";
      setPesanError(msg);
    } finally {
      setSedangMemuat(false);
    }
  }

  function handleGoogleLogin() {
    setPesanError("");
    setGoogleMemuat(true);
    window.location.href = window.location.origin + "/api/auth/google";
  }

  const isLoading = sedangMemuat || loading;

  return (
    <main className="flex min-h-screen items-center justify-center bg-linear-to-br from-emerald-50 via-white to-teal-50 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-emerald-100 bg-white p-6 shadow-xl shadow-emerald-900/5 sm:p-9">
        {/* Logo */}
        <Link href="/" className="mb-8 flex items-center justify-center gap-2.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-linear-to-br from-emerald-500 to-teal-700 text-xl font-bold text-white">
            B
          </span>
          <span className="text-xl font-extrabold text-emerald-900">
            Banyuwangi<span className="text-emerald-600">Trip</span>
          </span>
        </Link>

        <div className="mb-7 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Selamat datang kembali
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Masuk untuk melanjutkan pemesanan perjalanan wisatamu.
          </p>
        </div>

        {/* Tombol Google OAuth */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={googleMemuat || isLoading}
          className="mb-5 flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {googleMemuat ? (
            <span className="h-5 w-5 rounded-full border-2 border-slate-400 border-t-slate-700 animate-spin" />
          ) : (
            <GoogleIcon />
          )}
          {googleMemuat ? "Menghubungkan ke Google..." : "Masuk dengan Google"}
        </button>

        {/* Divider */}
        <div className="relative mb-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-3 text-slate-500 font-medium tracking-wider">
              atau gunakan email
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={tampilkanPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-20 text-sm outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100"
              />
              <button
                type="button"
                onClick={() => setTampilkanPassword(!tampilkanPassword)}
                className="absolute inset-y-0 right-3 text-xs font-semibold text-emerald-700 hover:text-emerald-900"
              >
                {tampilkanPassword ? "Sembunyikan" : "Lihat"}
              </button>
            </div>
          </div>

          {pesanError && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {pesanError}
            </p>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sedangMemuat ? "Memproses..." : "Masuk"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Belum punya akun?{" "}
          <Link
            href="/register"
            className="font-semibold text-emerald-700 hover:text-emerald-900"
          >
            Daftar sekarang
          </Link>
        </p>

        <Link
          href="/"
          className="mt-5 block text-center text-sm text-slate-500 hover:text-sky-600"
        >
          Kembali ke beranda
        </Link>
      </section>
    </main>
  );
}

// ─── Export page dengan Suspense (diperlukan oleh useSearchParams) ────────────
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-linear-to-br from-emerald-50 via-white to-teal-50">
          <div className="h-8 w-8 rounded-full border-4 border-emerald-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
