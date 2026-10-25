"use client";

import Link from "next/link";
import { useState, useRef, useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";

// ─── Google Icon ─────────────────────────────────────────────────────────────
function GoogleIcon({ className = "w-4 h-4 shrink-0" }: { className?: string }) {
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

// ─── Navbar Component ─────────────────────────────────────────────────────────
export function Navbar() {
  const { user, logout, loading } = useAuth();
  const pathname = usePathname();

  const [mounted, setMounted] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [currentHash, setCurrentHash] = useState("");

  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      setCurrentHash(window.location.hash);
      const handleHashChange = () => setCurrentHash(window.location.hash);
      window.addEventListener("hashchange", handleHashChange);
      return () => window.removeEventListener("hashchange", handleHashChange);
    }
  }, []);

  // Tutup dropdown saat klik di luar
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [dropdownOpen]);

  // Kunci scroll halaman saat mobile drawer dibuka
  useEffect(() => {
    if (mobileMoreOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMoreOpen]);

  // Tangani tombol Escape untuk menutup modal/dropdown
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDropdownOpen(false);
        setMobileMoreOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      setLoggingOut(true);
      setDropdownOpen(false);
      setMobileMoreOpen(false);
      await logout("/login");
    } finally {
      setLoggingOut(false);
    }
  }, [logout]);

  // Definisi tautan navigasi utama
  const navItems = [
    {
      href: "/",
      label: "Beranda",
      exact: true,
      icon: (active: boolean) => (
        <svg
          className="w-5 h-5"
          fill={active ? "currentColor" : "none"}
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={active ? 2 : 1.75}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25"
          />
        </svg>
      ),
    },
    {
      href: "/#paket-wisata",
      label: "Paket Wisata",
      hash: "#paket-wisata",
      icon: (active: boolean) => (
        <svg
          className="w-5 h-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={active ? 2.2 : 1.75}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      ),
    },
    {
      href: "/#keberangkatan",
      label: "Jadwal",
      hash: "#keberangkatan",
      icon: (active: boolean) => (
        <svg
          className="w-5 h-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={active ? 2.2 : 1.75}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5"
          />
        </svg>
      ),
    },
    {
      href: "/#keunggulan",
      label: "Keunggulan",
      hash: "#keunggulan",
      icon: (active: boolean) => (
        <svg
          className="w-5 h-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={active ? 2.2 : 1.75}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
          />
        </svg>
      ),
    },
  ];

  const isNavActive = (item: (typeof navItems)[number]) => {
    if (!mounted) return item.exact ? pathname === "/" : false;
    if (item.hash) {
      return pathname === "/" && currentHash === item.hash;
    }
    if (item.exact) {
      return pathname === "/" && (!currentHash || currentHash === "");
    }
    return pathname.startsWith(item.href);
  };

  const isLoggedIn = mounted && Boolean(user);
  const isAuthLoading = !mounted || (loading && !user);

  return (
    <>
      {/* ══════════════════════════════════════════════════════════
          1. HEADER ATAS (DESKTOP & MOBILE BAR)
      ══════════════════════════════════════════════════════════ */}
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-2xs transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between">

          {/* Logo Brand */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-primary-50 border border-primary-200/80 text-primary-600 flex items-center justify-center font-bold shadow-xs group-hover:bg-primary-600 group-hover:text-white transition-all">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5 transition-transform group-hover:scale-105"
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
            <div className="flex flex-col">
              <span className="font-bold text-slate-900 tracking-tight text-sm sm:text-base leading-tight group-hover:text-primary-600 transition-colors">
                Banyuwangi<span className="text-primary-600 font-extrabold">Trip</span>
              </span>
              <span className="text-[9px] sm:text-[10px] text-slate-500 font-medium tracking-wide">
                Sunrise of Java
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-2" aria-label="Navigasi Utama Desktop">
            {navItems.map((item) => {
              const active = isNavActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    if (item.hash) setCurrentHash(item.hash);
                    else setCurrentHash("");
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-sm transition-all duration-200 flex items-center gap-1.5 ${
                    active
                      ? "text-primary-600 font-bold bg-primary-50/80 shadow-2xs"
                      : "text-slate-600 hover:text-primary-600 hover:bg-slate-50 font-medium"
                  }`}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Desktop Auth Section */}
          <div className="hidden md:flex items-center gap-3">
            {isAuthLoading ? (
              <div className="w-28 h-8 rounded-xl bg-slate-100 animate-pulse" />
            ) : isLoggedIn && user ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((v) => !v)}
                  className="flex items-center gap-2 p-1.5 pl-2 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition cursor-pointer"
                  aria-expanded={dropdownOpen}
                  aria-haspopup="true"
                >
                  <div className="w-7 h-7 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-bold text-xs border border-primary-200/80 shrink-0">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-xs font-semibold text-slate-800 max-w-[110px] truncate">
                    {user.name.split(" ")[0]}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 border border-slate-200 px-1.5 py-0.5 rounded-md bg-slate-50">
                    {user.role === "ADMIN" ? "Admin" : "Buyer"}
                  </span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                      dropdownOpen ? "rotate-180" : ""
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {/* Dropdown Menu Popover */}
                {dropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-lg border border-slate-200 py-1 z-50 animate-fade-in divide-y divide-slate-100">
                    {/* Header User Card */}
                    <div className="flex items-center gap-3 px-4 py-3 bg-slate-50/50">
                      <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-bold text-sm border border-primary-200 shrink-0">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate leading-tight">
                          {user.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {user.email}
                        </p>
                        <span className="inline-block mt-1 text-[9px] font-bold uppercase tracking-wider text-primary-700 bg-primary-50 border border-primary-200 px-1.5 py-0.2 rounded">
                          {user.role}
                        </span>
                      </div>
                    </div>

                    {/* Navigation Menu Inside Dropdown */}
                    <div className="p-1.5 space-y-0.5">
                      {user.role === "ADMIN" && (
                        <Link
                          href="/admin"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                        >
                          <div className="w-7 h-7 rounded-lg bg-primary-100 text-primary-700 flex items-center justify-center">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
                            </svg>
                          </div>
                          <span>Dashboard Admin</span>
                        </Link>
                      )}

                      <Link
                        href="/account"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-primary-700 transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                          </svg>
                        </div>
                        <span>Akun Saya</span>
                      </Link>

                      <Link
                        href="/account/bookings"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-primary-700 transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z" />
                          </svg>
                        </div>
                        <span>Pesanan Saya</span>
                      </Link>

                      <Link
                        href="/#paket-wisata"
                        onClick={() => {
                          setDropdownOpen(false);
                          setCurrentHash("#paket-wisata");
                        }}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-primary-700 transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="m8 3 4 8 5-5 5 15H2L8 3z" />
                          </svg>
                        </div>
                        <span>Daftar Paket Wisata</span>
                      </Link>
                    </div>

                    {/* Logout Button */}
                    <div className="p-1.5">
                      <button
                        type="button"
                        onClick={handleLogout}
                        disabled={loggingOut}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                          {loggingOut ? (
                            <span className="w-3.5 h-3.5 border-2 border-rose-400 border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" />
                            </svg>
                          )}
                        </div>
                        <span>{loggingOut ? "Keluar akun..." : "Keluar Akun"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link href="/login" className="btn-secondary !py-1.5 !px-3.5 text-xs font-semibold">
                  Masuk
                </Link>
                <Link href="/register" className="btn-primary !py-1.5 !px-3.5 text-xs font-semibold">
                  Daftar
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Right Bar Actions (Quick Explorer + Drawer/Login trigger) */}
          <div className="flex md:hidden items-center gap-2">
            <Link
              href="/#paket-wisata"
              onClick={() => setCurrentHash("#paket-wisata")}
              className="p-2 rounded-xl text-slate-600 hover:text-primary-600 hover:bg-slate-100 transition active:scale-95"
              title="Cari Paket Wisata"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
              </svg>
            </Link>

            {isLoggedIn && user ? (
              <button
                type="button"
                onClick={() => setMobileMoreOpen(true)}
                className="w-8 h-8 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-bold text-xs border border-primary-200/80 cursor-pointer active:scale-95 transition"
                aria-label="Buka menu akun"
              >
                {user.name.charAt(0).toUpperCase()}
              </button>
            ) : (
              <Link
                href="/login"
                className="px-3 py-1.5 rounded-lg bg-primary-50 text-primary-700 border border-primary-200/80 text-xs font-semibold hover:bg-primary-100 transition active:scale-95"
              >
                Masuk
              </Link>
            )}
          </div>

        </div>
      </header>

      {/* ══════════════════════════════════════════════════════════
          2. BOTTOM NAVIGATION BAR (KHUSUS MOBILE — 5 ITEM)
          Beranda · Paket Wisata · Jadwal · Keunggulan · Lainnya
      ══════════════════════════════════════════════════════════ */}
      <nav
        aria-label="Navigasi Bawah Ponsel"
        className="fixed bottom-0 inset-x-0 z-50 md:hidden bg-white/95 backdrop-blur-lg border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.07)] pb-[max(env(safe-area-inset-bottom,0px),4px)] pt-1 select-none"
      >
        <div className="grid grid-cols-5 items-center max-w-lg mx-auto px-1">
          {navItems.map((item) => {
            const active = isNavActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  if (item.hash) setCurrentHash(item.hash);
                  else setCurrentHash("");
                }}
                className={`flex flex-col items-center justify-center py-1.5 px-1 min-w-0 transition-all active:scale-90 ${
                  active ? "text-primary-600" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <div
                  className={`p-1.5 rounded-xl transition-all duration-200 flex items-center justify-center ${
                    active ? "bg-primary-50 text-primary-600" : ""
                  }`}
                >
                  {item.icon(active)}
                </div>
                <span
                  className={`text-[10px] leading-tight truncate max-w-full tracking-tight ${
                    active ? "font-bold text-primary-700" : "font-medium text-slate-500"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}

          {/* Item 5: Menu "Lainnya" — Drawer akun & informasi */}
          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            className={`flex flex-col items-center justify-center py-1.5 px-1 min-w-0 transition-all active:scale-90 cursor-pointer ${
              mobileMoreOpen ? "text-primary-600" : "text-slate-500 hover:text-slate-800"
            }`}
            aria-label="Buka menu lainnya"
          >
            <div
              className={`p-1.5 rounded-xl flex items-center justify-center transition-all ${
                mobileMoreOpen ? "bg-primary-50 text-primary-600" : ""
              }`}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </div>
            <span
              className={`text-[10px] leading-tight truncate max-w-full tracking-tight ${
                mobileMoreOpen ? "font-bold text-primary-700" : "font-medium text-slate-500"
              }`}
            >
              Lainnya
            </span>
          </button>
        </div>
      </nav>

      {/* ══════════════════════════════════════════════════════════
          3. SLIDE-UP DRAWER "LAINNYA" (MOBILE)
      ══════════════════════════════════════════════════════════ */}
      {mounted && mobileMoreOpen && (
        <div className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="Menu Navigasi dan Akun">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileMoreOpen(false)}
          />

          {/* Sheet Container */}
          <div className="fixed inset-x-0 bottom-0 max-h-[80vh] bg-white rounded-t-2xl shadow-2xl border-t border-slate-200 overflow-y-auto pb-[max(env(safe-area-inset-bottom,0px),16px)] animate-slide-up z-10">

            {/* Sheet Handle & Header */}
            <div className="px-4 pt-3 pb-2 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary-600" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Menu & Akun</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                aria-label="Tutup menu"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* ── Status Akun Pengguna ── */}
              {isLoggedIn && user ? (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-bold text-sm border border-primary-200 shrink-0">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate leading-tight">
                          {user.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate leading-tight mt-0.5">
                          {user.email}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-primary-100 text-primary-700 border border-primary-200/80">
                      {user.role}
                    </span>
                  </div>

                  {/* Jika ADMIN: Tombol Menuju Dashboard Admin */}
                  {user.role === "ADMIN" && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileMoreOpen(false)}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs active:scale-98 transition shadow-xs"
                    >
                      <div className="flex items-center gap-2">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
                        </svg>
                        <span>Buka Dashboard Admin</span>
                      </div>
                      <svg className="w-3.5 h-3.5 text-white/70" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
                      </svg>
                    </Link>
                  )}

                  {/* Tautan Akun Saya & Pesanan Saya untuk Mobile */}
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/account"
                      onClick={() => setMobileMoreOpen(false)}
                      className="flex items-center justify-center gap-1.5 p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs active:scale-98 transition shadow-2xs"
                    >
                      <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                      </svg>
                      <span>Akun Saya</span>
                    </Link>
                    <Link
                      href="/account/bookings"
                      onClick={() => setMobileMoreOpen(false)}
                      className="flex items-center justify-center gap-1.5 p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs active:scale-98 transition shadow-2xs"
                    >
                      <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z" />
                      </svg>
                      <span>Pesanan Saya</span>
                    </Link>
                  </div>

                  {/* Tombol Logout Mobile */}
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-rose-50 text-rose-600 font-semibold text-xs hover:bg-rose-100 transition cursor-pointer active:scale-98 disabled:opacity-50"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" />
                    </svg>
                    <span>{loggingOut ? "Mengakhiri sesi..." : "Keluar Akun"}</span>
                  </button>
                </div>
              ) : (
                /* Pengguna Belum Login */
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div>
                    <p className="text-xs font-bold text-slate-800">Akun Wisatawan</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Masuk untuk memesan perjalanan atau melihat status reservasi.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/login"
                      onClick={() => setMobileMoreOpen(false)}
                      className="py-2.5 px-3 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold text-center shadow-xs transition active:scale-98"
                    >
                      Masuk
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileMoreOpen(false)}
                      className="py-2.5 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold text-center transition active:scale-98"
                    >
                      Daftar Baru
                    </Link>
                  </div>

                  <a
                    href="/api/auth/google"
                    onClick={() => setMobileMoreOpen(false)}
                    className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition shadow-2xs active:scale-98"
                  >
                    <GoogleIcon />
                    <span>Lanjutkan dengan Google</span>
                  </a>
                </div>
              )}

              {/* ── Menu Jelajahi Cepat ── */}
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 px-0.5">
                  Jelajahi Paket
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <Link
                    href="/#paket-wisata"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      setCurrentHash("#paket-wisata");
                    }}
                    className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl border border-primary-100 bg-primary-50/60 text-primary-700 hover:bg-primary-100/70 transition text-center active:scale-95"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m8 3 4 8 5-5 5 15H2L8 3z" />
                    </svg>
                    <span className="text-[10px] font-bold leading-tight">Paket Trip</span>
                  </Link>

                  <Link
                    href="/#keberangkatan"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      setCurrentHash("#keberangkatan");
                    }}
                    className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl border border-amber-100 bg-amber-50/60 text-amber-800 hover:bg-amber-100/70 transition text-center active:scale-95"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5" />
                    </svg>
                    <span className="text-[10px] font-bold leading-tight">Jadwal</span>
                  </Link>

                  <Link
                    href="/#keunggulan"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      setCurrentHash("#keunggulan");
                    }}
                    className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl border border-emerald-100 bg-emerald-50/60 text-emerald-800 hover:bg-emerald-100/70 transition text-center active:scale-95"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
                    </svg>
                    <span className="text-[10px] font-bold leading-tight">Jaminan</span>
                  </Link>
                </div>
              </div>

              {/* ── Bantuan WhatsApp ── */}
              <div className="pt-2 border-t border-slate-100">
                <a
                  href="https://wa.me/6281234567890?text=Halo%20Admin%20BanyuwangiTrip,%20saya%20ingin%20konsultasi%20paket%20wisata"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-800 font-semibold text-xs hover:bg-emerald-100 transition active:scale-98"
                >
                  <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                  </svg>
                  <span>Chat WhatsApp Tim Bantuan</span>
                </a>
              </div>

            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default Navbar;
