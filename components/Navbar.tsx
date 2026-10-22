"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/context/auth-context";

// ─── Google Icon untuk tombol login ──────────────────────────────────────────
function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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

// ─── Navbar ───────────────────────────────────────────────────────────────────

export function Navbar() {
  const { user, logout, loading } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    await logout("/login");
    // logout() sudah melakukan redirect; setLoggingOut hanya sebagai fallback
    setLoggingOut(false);
  }

  return (
    <header className="sticky top-0 z-50 w-full bg-white/90 backdrop-blur-md border-b border-emerald-100 shadow-xs transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 md:h-20">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
              </svg>
            </div>
            <div>
              <span className="text-xl font-bold bg-gradient-to-r from-emerald-800 to-teal-700 bg-clip-text text-transparent">
                Banyuwangi<span className="text-emerald-600 font-extrabold">Trip</span>
              </span>
              <span className="hidden sm:block text-[10px] tracking-widest uppercase font-semibold text-emerald-600/80 -mt-1">
                Sunrise of Java
              </span>
            </div>
          </Link>

          {/* Navigation Links Desktop */}
          <nav className="hidden md:flex items-center gap-8">
            <Link
              href="/"
              className="text-sm font-semibold text-emerald-900 hover:text-emerald-600 transition-colors"
            >
              Beranda
            </Link>
            <Link
              href="#paket-wisata"
              className="text-sm font-medium text-gray-600 hover:text-emerald-700 transition-colors"
            >
              Paket Wisata
            </Link>
            <Link
              href="#keberangkatan"
              className="text-sm font-medium text-gray-600 hover:text-emerald-700 transition-colors"
            >
              Jadwal
            </Link>
            <Link
              href="#keunggulan"
              className="text-sm font-medium text-gray-600 hover:text-emerald-700 transition-colors"
            >
              Mengapa Kami
            </Link>
          </nav>

          {/* User Auth Section — Desktop */}
          <div className="hidden md:flex items-center gap-4">
            {loading && !user ? (
              // Skeleton saat loading awal — hindari layout shift
              <div className="w-32 h-9 rounded-xl bg-gray-100 animate-pulse" />
            ) : user ? (
              <div className="flex items-center gap-3">
                {/* Link Dashboard Admin — hanya untuk ADMIN */}
                {user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    className="text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition-colors"
                  >
                    Dashboard Admin
                  </Link>
                )}

                {/* Avatar + Nama + Role */}
                <div className="flex items-center gap-2.5 pl-2 border-l border-gray-200">
                  <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center font-semibold text-sm shadow-sm">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="text-left text-xs">
                    <p className="font-semibold text-gray-800 leading-tight">
                      {user.name.split(" ")[0]}
                    </p>
                    <p className="text-gray-500 text-[10px] uppercase tracking-wider">
                      {user.role}
                    </p>
                  </div>
                </div>

                {/* Tombol Logout */}
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-50 cursor-pointer"
                  aria-label="Keluar dari akun"
                >
                  {loggingOut ? (
                    <span className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <svg
                      className="w-3.5 h-3.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75"
                      />
                    </svg>
                  )}
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Link
                  href="/login"
                  className="px-5 py-2.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 transition-colors"
                >
                  Masuk
                </Link>
                <Link
                  href="/login"
                  onClick={(e) => {
                    e.preventDefault();
                    window.location.href = "/api/auth/google";
                  }}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 shadow-sm transition-all"
                >
                  <GoogleIcon />
                  <span className="hidden lg:inline">Masuk dengan Google</span>
                </Link>
                <Link
                  href="/register"
                  className="px-5 py-2.5 text-sm font-semibold rounded-full bg-emerald-600 text-white hover:bg-emerald-700 shadow-md shadow-emerald-600/20 hover:shadow-emerald-600/30 transition-all hover:-translate-y-0.5"
                >
                  Daftar
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="md:hidden flex items-center">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              type="button"
              className="p-2 rounded-lg text-gray-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-emerald-100 bg-white/98 px-4 pt-2 pb-6 space-y-3">
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-md text-base font-medium text-emerald-900 bg-emerald-50/50"
          >
            Beranda
          </Link>
          <Link
            href="#paket-wisata"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:bg-emerald-50"
          >
            Paket Wisata
          </Link>
          <Link
            href="#keberangkatan"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:bg-emerald-50"
          >
            Jadwal Keberangkatan
          </Link>
          <Link
            href="#keunggulan"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:bg-emerald-50"
          >
            Mengapa Kami
          </Link>

          <div className="pt-4 border-t border-gray-100 flex flex-col gap-2">
            {user ? (
              <div className="space-y-2">
                <div className="flex items-center gap-3 px-3 py-2">
                  <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">{user.name}</p>
                    <p className="text-xs text-gray-500">{user.email}</p>
                  </div>
                </div>

                {/* Dashboard Admin — hanya untuk ADMIN */}
                {user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-center w-full py-2.5 rounded-lg bg-emerald-100 text-emerald-800 font-semibold text-sm"
                  >
                    Dashboard Admin
                  </Link>
                )}

                {/* Tombol Logout Mobile */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleLogout();
                  }}
                  disabled={loggingOut}
                  className="block w-full text-center py-2.5 rounded-lg border border-red-200 text-red-600 font-semibold text-sm hover:bg-red-50 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {loggingOut ? "Keluar..." : "Keluar"}
                </button>
              </div>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-center w-full py-2.5 rounded-lg border border-emerald-600 text-emerald-700 font-semibold text-sm"
                >
                  Masuk
                </Link>
                <a
                  href="/api/auth/google"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg border border-gray-300 bg-white text-gray-700 font-semibold text-sm"
                >
                  <GoogleIcon />
                  Masuk dengan Google
                </a>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-center w-full py-2.5 rounded-lg bg-emerald-600 text-white font-semibold text-sm shadow-sm"
                >
                  Daftar Akun Baru
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
