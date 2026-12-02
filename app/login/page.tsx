"use client";

import Link from "next/link";
import { useState, Suspense, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import {
  AuthShell,
  GoogleIcon,
  PasswordToggleButton,
} from "@/components/auth/AuthShell";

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

const INPUT_CLASS =
  "min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#1B3A4B] placeholder:text-[#8299A5] outline-none transition focus:border-[#3B9ECF] focus:ring-2 focus:ring-[#3B9ECF]/20 sm:text-sm";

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
  const [pesanError, setPesanError] = useState(() =>
    queryError ? resolveErrorMessage(queryError) : "",
  );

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
      const msg =
        err instanceof Error ? err.message : "Login gagal. Silakan coba lagi.";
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
    <AuthShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#1B3A4B]">
          Masuk ke akun Anda
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-[#8299A5]">
          Masuk untuk melanjutkan pemesanan perjalanan wisatamu.
        </p>
      </div>

      {/* Tombol Google OAuth */}
      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={googleMemuat || isLoading}
        className="mb-5 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-semibold text-[#1B3A4B] transition hover:border-[#B9D7E8] hover:bg-[#F3F8FA] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {googleMemuat ? (
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#B9D7E8] border-t-[#3B9ECF]" />
        ) : (
          <GoogleIcon />
        )}
        <span>
          {googleMemuat ? "Menghubungkan ke Google..." : "Masuk dengan Google"}
        </span>
      </button>

      {/* Divider Email */}
      <div className="relative mb-5">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-[#E2EAF0]" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white px-3 font-medium tracking-wider text-[#8299A5]">
            atau gunakan email
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-sm font-semibold text-[#1B3A4B]"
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
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-sm font-semibold text-[#1B3A4B]"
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
              className={`${INPUT_CLASS} pr-12`}
            />
            <PasswordToggleButton
              visible={tampilkanPassword}
              onToggle={() => setTampilkanPassword((prev) => !prev)}
            />
          </div>
        </div>

        {pesanError && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {pesanError}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="mt-1 flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-xl bg-[#3B9ECF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2B84B2] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {sedangMemuat ? "Memproses..." : "Masuk"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[#274454]">
        Belum punya akun?{" "}
        <Link
          href="/register"
          className="font-semibold text-[#3B9ECF] transition hover:text-[#2B84B2]"
        >
          Daftar sekarang
        </Link>
      </p>
    </AuthShell>
  );
}

// ─── Export page dengan Suspense (diperlukan oleh useSearchParams) ────────────
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F3F8FA]">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#3B9ECF] border-t-transparent" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
