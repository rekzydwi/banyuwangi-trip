"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AuthShell,
  GoogleIcon,
  PasswordToggleButton,
} from "@/components/auth/AuthShell";

const INPUT_CLASS =
  "min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#1B3A4B] placeholder:text-[#8299A5] outline-none transition focus:border-[#3B9ECF] focus:ring-2 focus:ring-[#3B9ECF]/20 sm:text-sm";

export default function RegisterPage() {
  const router = useRouter();

  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [konfirmasiPassword, setKonfirmasiPassword] = useState("");
  const [tampilkanPassword, setTampilkanPassword] = useState(false);
  const [tampilkanKonfirmasiPassword, setTampilkanKonfirmasiPassword] =
    useState(false);
  const [sedangMemuat, setSedangMemuat] = useState(false);
  const [googleMemuat, setGoogleMemuat] = useState(false);
  const [pesanError, setPesanError] = useState("");
  const [berhasil, setBerhasil] = useState(false);

  const hasKonfirmasi = konfirmasiPassword.length > 0;
  const isPasswordMatch = hasKonfirmasi && password === konfirmasiPassword;

  function handleGoogleDaftar() {
    setPesanError("");
    setGoogleMemuat(true);
    window.location.href = window.location.origin + "/api/auth/google";
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPesanError("");
    setBerhasil(false);

    if (nama.trim().length < 2) {
      setPesanError("Nama minimal 2 karakter.");
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setPesanError("Format email tidak valid.");
      return;
    }

    if (password.length < 8) {
      setPesanError("Password minimal 8 karakter.");
      return;
    }

    if (new TextEncoder().encode(password).length > 72) {
      setPesanError("Password terlalu panjang. Maksimal 72 byte.");
      return;
    }

    if (password !== konfirmasiPassword) {
      setPesanError("Konfirmasi password belum cocok.");
      return;
    }

    setSedangMemuat(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nama,
          email,
          password,
        }),
      });

      const hasil = await response.json();

      if (!response.ok) {
        const daftarError = hasil.errors
          ? Object.values(hasil.errors).flat().join(" ")
          : "";

        setPesanError(
          daftarError || hasil.message || "Registrasi gagal. Silakan coba lagi.",
        );
        return;
      }

      setBerhasil(true);
      setPassword("");
      setKonfirmasiPassword("");
    } catch {
      setPesanError(
        "Tidak dapat terhubung ke server. Periksa koneksi dan coba lagi.",
      );
    } finally {
      setSedangMemuat(false);
    }
  }

  return (
    <AuthShell
      sideHeadline="Mulai Rencanakan Liburan Banyuwangi dari Satu Akun."
      sideDescription="Daftar secara gratis untuk memesan paket wisata pilihan, memilih jadwal keberangkatan, dan memantau konfirmasi perjalananmu."
    >
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-[#1B3A4B]">
          Buat akun baru
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-[#8299A5]">
          Daftar untuk mulai merencanakan perjalananmu di Banyuwangi.
        </p>
      </div>

      {/* Tombol Daftar dengan Google */}
      {!berhasil && (
        <>
          <button
            type="button"
            onClick={handleGoogleDaftar}
            disabled={googleMemuat || sedangMemuat}
            className="mb-4 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-semibold text-[#1B3A4B] transition hover:border-[#B9D7E8] hover:bg-[#F3F8FA] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {googleMemuat ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#B9D7E8] border-t-[#3B9ECF]" />
            ) : (
              <GoogleIcon />
            )}
            <span>
              {googleMemuat
                ? "Menghubungkan ke Google..."
                : "Daftar dengan Google"}
            </span>
          </button>

          <div className="relative mb-4">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-[#E2EAF0]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-3 font-medium tracking-wider text-[#8299A5]">
                atau daftar dengan email
              </span>
            </div>
          </div>
        </>
      )}

      {berhasil ? (
        <div className="space-y-4">
          <div
            role="status"
            className="rounded-xl border border-[#B9D7E8] bg-[#F3F8FA] p-5 text-center"
          >
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#3B9ECF] border border-[#E2EAF0]">
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m4.5 12.75 6 6 9-13.5"
                />
              </svg>
            </div>
            <p className="text-base font-bold text-[#1B3A4B]">
              Registrasi berhasil!
            </p>
            <p className="mt-1 text-sm text-[#274454]">
              Akunmu sudah dibuat. Silakan masuk untuk melanjutkan.
            </p>
          </div>

          <button
            type="button"
            onClick={() => router.push("/login")}
            className="flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-xl bg-[#3B9ECF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2B84B2]"
          >
            Lanjut ke halaman masuk
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          <div>
            <label
              htmlFor="nama"
              className="mb-1.5 block text-sm font-semibold text-[#1B3A4B]"
            >
              Nama lengkap
            </label>
            <input
              id="nama"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              maxLength={80}
              value={nama}
              onChange={(event) => setNama(event.target.value)}
              placeholder="Nama lengkapmu"
              className={INPUT_CLASS}
            />
          </div>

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
              onChange={(event) => setEmail(event.target.value)}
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
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Minimal 8 karakter"
                className={`${INPUT_CLASS} pr-12`}
              />
              <PasswordToggleButton
                visible={tampilkanPassword}
                onToggle={() => setTampilkanPassword((prev) => !prev)}
              />
            </div>
            <p className="mt-1 text-xs text-[#8299A5]">Minimal 8 karakter</p>
          </div>

          <div>
            <label
              htmlFor="konfirmasiPassword"
              className="mb-1.5 block text-sm font-semibold text-[#1B3A4B]"
            >
              Konfirmasi password
            </label>
            <div className="relative">
              <input
                id="konfirmasiPassword"
                type={tampilkanKonfirmasiPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                value={konfirmasiPassword}
                onChange={(event) => setKonfirmasiPassword(event.target.value)}
                placeholder="Ulangi password"
                className={`${INPUT_CLASS} pr-12 ${
                  hasKonfirmasi && !isPasswordMatch
                    ? "border-red-300 focus:border-red-500 focus:ring-red-200"
                    : ""
                }`}
              />
              <PasswordToggleButton
                visible={tampilkanKonfirmasiPassword}
                onToggle={() =>
                  setTampilkanKonfirmasiPassword((prev) => !prev)
                }
                labelVisible="Sembunyikan konfirmasi password"
                labelHidden="Lihat konfirmasi password"
              />
            </div>
            {hasKonfirmasi && (
              <p
                className={`mt-1 text-xs font-medium ${
                  isPasswordMatch ? "text-emerald-700" : "text-red-600"
                }`}
              >
                {isPasswordMatch
                  ? "Password cocok"
                  : "Konfirmasi password belum cocok"}
              </p>
            )}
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
            disabled={sedangMemuat}
            className="mt-1 flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-xl bg-[#3B9ECF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2B84B2] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sedangMemuat ? "Mendaftarkan..." : "Buat akun"}
          </button>
        </form>
      )}

      <p className="mt-5 text-center text-sm text-[#274454]">
        Sudah punya akun?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#3B9ECF] transition hover:text-[#2B84B2]"
        >
          Masuk
        </Link>
      </p>
    </AuthShell>
  );
}
