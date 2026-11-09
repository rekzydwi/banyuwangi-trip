"use client";

import Link from "next/link";
import { useState, useRef, useEffect, useCallback, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";

const emptySubscribe = () => () => {};

// ─── Paket Trip Dropdown Items ───────────────────────────────────────────────
const PACKAGE_MENU_ITEMS = [
  {
    title: "Semua Paket",
    desc: "Koleksi lengkap seluruh paket wisata Banyuwangi",
    href: "/packages",
    badge: "Populer",
  },
  {
    title: "One Day Trip",
    desc: "Petualangan 1 hari penuh waktu efisien & maksimal",
    href: "/packages/one-day",
  },
  {
    title: "2 Hari 1 Malam (2D1N)",
    desc: "Eksplorasi akhir pekan santai Ijen & Baluran",
    href: "/packages/2d1n",
  },
  {
    title: "3 Hari 2 Malam (3D2N)",
    desc: "Paket komprehensif gunung, savana, & bahari",
    href: "/packages/3d2n",
  },
  {
    title: "Open Trip",
    desc: "Bergabung bersama wisatawan lain, hemat & seru",
    href: "/packages/open-trip",
    badge: "Hemat",
  },
];

export function Navbar() {
  const { user, logout, loading } = useAuth();
  const pathname = usePathname();

  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [packagesOpen, setPackagesOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobilePackagesAccordion, setMobilePackagesAccordion] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Close menus on route change during render
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setPackagesOpen(false);
    setUserDropdownOpen(false);
    setMobileDrawerOpen(false);
  }

  const packagesRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const packagesCloseTimeout = useRef<NodeJS.Timeout | null>(null);

  const isHome = pathname === "/";

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 30);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (packagesRef.current && !packagesRef.current.contains(event.target as Node)) {
        setPackagesOpen(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Prevent body scroll when mobile drawer open
  useEffect(() => {
    if (mobileDrawerOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileDrawerOpen]);

  // Handle escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPackagesOpen(false);
        setUserDropdownOpen(false);
        setMobileDrawerOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      setLoggingOut(true);
      setUserDropdownOpen(false);
      setMobileDrawerOpen(false);
      await logout("/login");
    } finally {
      setLoggingOut(false);
    }
  }, [logout]);

  const handlePackagesMouseEnter = () => {
    if (packagesCloseTimeout.current) {
      clearTimeout(packagesCloseTimeout.current);
    }
    setPackagesOpen(true);
  };

  const handlePackagesMouseLeave = () => {
    packagesCloseTimeout.current = setTimeout(() => {
      setPackagesOpen(false);
    }, 150);
  };

  const isLoggedIn = mounted && Boolean(user);
  const isAuthLoading = !mounted || (loading && !user);

  // Dynamic header styling according to Home page & scroll state:
  // On Home: transparent when at top (no border, no line), dark navy backdrop when scrolled.
  // On other pages: solid dark navy and sticky.
  const headerClasses = isHome
    ? scrolled
      ? "fixed top-0 inset-x-0 z-50 bg-[#0a1626]/95 backdrop-blur-md shadow-md shadow-black/25 border-b border-white/10 transition-all duration-300"
      : "absolute top-0 inset-x-0 z-50 bg-transparent border-none transition-all duration-300"
    : "sticky top-0 z-50 w-full bg-[#0a1626] border-b border-white/10 shadow-sm transition-all duration-300";

  return (
    <>
      <header className={headerClasses}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
          {/* ─── 1. Brand Logo (Left) ─── */}
          <Link href="/" className="flex items-center gap-3 group shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-sky-400 to-blue-600 text-white flex items-center justify-center font-bold shadow-md shadow-sky-500/25 group-hover:scale-105 transition-transform shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5 sm:w-6 sm:h-6"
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
              <span className="font-extrabold text-white tracking-tight text-base sm:text-lg leading-tight drop-shadow-xs">
                Trip <span className="text-sky-400">Banyuwangi</span>
              </span>
              <span className="text-[10px] sm:text-[11px] text-slate-300 font-medium tracking-wide">
                Sunrise of Java
              </span>
            </div>
          </Link>

          {/* ─── 2. Desktop Navigation Menu (Center) ─── */}
          <nav className="hidden lg:flex items-center gap-1 xl:gap-2 mx-auto" aria-label="Navigasi Utama">
            {/* Home */}
            <Link
              href="/"
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                pathname === "/"
                  ? "text-white font-semibold"
                  : "text-white/80 hover:text-white"
              }`}
            >
              Home
            </Link>

            {/* Paket Trip with Dropdown */}
            <div
              ref={packagesRef}
              className="relative"
              onMouseEnter={handlePackagesMouseEnter}
              onMouseLeave={handlePackagesMouseLeave}
            >
              <button
                type="button"
                onClick={() => setPackagesOpen((prev) => !prev)}
                className={`px-3 py-2 text-sm font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  pathname.startsWith("/packages") || packagesOpen
                    ? "text-white font-semibold"
                    : "text-white/80 hover:text-white"
                }`}
                aria-expanded={packagesOpen}
                aria-haspopup="true"
              >
                <span>Paket Trip</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform duration-200 text-white/70 ${
                    packagesOpen ? "rotate-180 text-white" : ""
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {/* Paket Trip Dropdown Popover */}
              {packagesOpen && (
                <div className="absolute left-1/2 -translate-x-1/2 mt-2 w-80 rounded-2xl bg-[#0c1c33]/98 border border-white/20 shadow-2xl p-3 z-50 animate-fade-in backdrop-blur-xl">
                  <div className="px-3 py-2 border-b border-white/10 mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                      Pilihan Paket Wisata
                    </span>
                  </div>
                  <div className="space-y-1">
                    {PACKAGE_MENU_ITEMS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setPackagesOpen(false)}
                        className={`block p-2.5 rounded-xl transition-all group ${
                          pathname === item.href
                            ? "bg-sky-500/20 text-sky-300"
                            : "hover:bg-white/10 text-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold group-hover:text-sky-300 transition-colors">
                            {item.title}
                          </span>
                          {item.badge && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-sky-500/20 text-sky-300 border border-sky-400/30">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 leading-snug">
                          {item.desc}
                        </p>
                      </Link>
                    ))}
                  </div>
                  <div className="pt-2 mt-2 border-t border-white/10">
                    <Link
                      href="/packages"
                      onClick={() => setPackagesOpen(false)}
                      className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-sky-400 hover:bg-sky-500/10 transition-colors"
                    >
                      <span>Lihat Semua Paket</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Destinasi */}
            <Link
              href={isHome ? "#destinasi" : "/#destinasi"}
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                pathname.startsWith("/destinasi")
                  ? "text-white font-bold"
                  : "text-white/80 hover:text-white"
              }`}
            >
              Destinasi
            </Link>

            {/* Artikel */}
            <Link
              href="/artikel"
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                pathname.startsWith("/artikel")
                  ? "text-white font-semibold"
                  : "text-white/80 hover:text-white"
              }`}
            >
              Artikel
            </Link>

            {/* Tentang Kami */}
            <Link
              href="/tentang-kami"
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                pathname === "/tentang-kami"
                  ? "text-white font-semibold"
                  : "text-white/80 hover:text-white"
              }`}
            >
              Tentang Kami
            </Link>

            {/* Contact */}
            <Link
              href="/contact"
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                pathname === "/contact"
                  ? "text-white font-semibold"
                  : "text-white/80 hover:text-white"
              }`}
            >
              Contact
            </Link>
          </nav>

          {/* ─── 3. Desktop Right Side Action (Auth: Masuk / Daftar OR User Menu) ─── */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            {isAuthLoading ? (
              <div className="h-9 w-28 rounded-xl bg-white/10 animate-pulse" />
            ) : isLoggedIn && user ? (
              <div className="relative" ref={userDropdownRef}>
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen((v) => !v)}
                  className="flex items-center gap-2 p-1.5 pr-3 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                  aria-expanded={userDropdownOpen}
                  aria-haspopup="true"
                  title={`Akun: ${user.name}`}
                >
                  <div className="w-8 h-8 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-xs font-semibold max-w-[120px] truncate">
                    {user.name}
                  </span>
                  <svg
                    className={`w-3.5 h-3.5 transition-transform text-slate-300 ${userDropdownOpen ? "rotate-180" : ""}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m19 9-7 7-7-7" />
                  </svg>
                </button>

                {/* Dropdown Menu User */}
                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-[#0c1c33] rounded-2xl shadow-2xl border border-white/15 py-1 z-50 animate-fade-in divide-y divide-white/10 text-white backdrop-blur-xl">
                    <div className="flex items-center gap-3 px-4 py-3 bg-white/5">
                      <div className="w-9 h-9 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold text-sm shrink-0">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate leading-tight">
                          {user.name}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {user.email}
                        </p>
                        <span className="inline-block mt-1 text-[9px] font-bold uppercase tracking-wider text-sky-300 bg-sky-500/20 border border-sky-400/30 px-1.5 py-0.2 rounded">
                          Role: {user.role}
                        </span>
                      </div>
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      {user.role === "ADMIN" && (
                        <Link
                          href="/admin"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-sky-300 transition-colors"
                        >
                          <svg className="w-4 h-4 text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
                          </svg>
                          <span>Dashboard Admin</span>
                        </Link>
                      )}

                      <Link
                        href="/account"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-sky-300 transition-colors"
                      >
                        <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                        </svg>
                        <span>Akun Saya</span>
                      </Link>

                      <Link
                        href="/account/bookings"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-sky-300 transition-colors"
                      >
                        <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z" />
                        </svg>
                        <span>Pesanan Saya</span>
                      </Link>

                      <Link
                        href="/packages"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-sky-300 transition-colors"
                      >
                        <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="m8 3 4 8 5-5 5 15H2L8 3z" />
                        </svg>
                        <span>Daftar Paket Wisata</span>
                      </Link>
                    </div>

                    <div className="p-1.5">
                      <button
                        type="button"
                        onClick={handleLogout}
                        disabled={loggingOut}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <svg className="w-4 h-4 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" />
                        </svg>
                        <span>{loggingOut ? "Mengakhiri sesi..." : "Keluar Akun"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <Link
                  href="/login"
                  className="px-4 py-2 rounded-full text-xs sm:text-sm font-medium text-white/90 hover:text-white hover:bg-white/10 border border-white/30 backdrop-blur-xs transition active:scale-95"
                >
                  Masuk
                </Link>
                <a
                  href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"}?text=Halo%20Tripture`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2 rounded-full text-xs sm:text-sm font-semibold bg-sky-500 hover:bg-sky-600 text-white shadow-sm transition active:scale-95 inline-flex items-center gap-1.5"
                >
                  WhatsApp
                </a>
              </div>
            )}
          </div>

          {/* ─── 4. Mobile Quick Actions (Hamburger & User/Login) ─── */}
          <div className="flex lg:hidden items-center gap-2">
            {isLoggedIn && user ? (
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="w-8 h-8 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold text-xs shrink-0 border border-sky-300/40"
              >
                {user.name.charAt(0).toUpperCase()}
              </button>
            ) : (
              <Link
                href="/login"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white/90 hover:text-white bg-white/10 border border-white/25 transition"
              >
                Masuk
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="p-2 rounded-xl text-white hover:bg-white/10 transition cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* ─── 5. Mobile Drawer Sheet ─── */}
      {mounted && mobileDrawerOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={() => setMobileDrawerOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 w-full max-w-sm bg-[#0b1728] border-l border-white/10 shadow-2xl flex flex-col z-10 text-white overflow-y-auto">
            {/* Header Drawer */}
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-sky-500 flex items-center justify-center text-white font-bold text-xs">
                  TB
                </div>
                <span className="font-bold text-sm tracking-tight text-white">
                  Trip Banyuwangi
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="Tutup menu"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* User Profile Card Mobile (if logged in) */}
            {isLoggedIn && user ? (
              <div className="p-4 border-b border-white/10 bg-white/5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold text-base shrink-0">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate">{user.name}</p>
                    <p className="text-xs text-slate-400 truncate">{user.email}</p>
                    <span className="inline-block mt-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-300 bg-sky-500/20 px-1.5 py-0.2 rounded">
                      {user.role}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Link
                    href="/account"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-center text-xs font-semibold text-slate-200 transition"
                  >
                    Akun Saya
                  </Link>
                  <Link
                    href="/account/bookings"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-center text-xs font-semibold text-slate-200 transition"
                  >
                    Pesanan Saya
                  </Link>
                </div>

                {user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="block w-full py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs text-center transition"
                  >
                    Dashboard Admin
                  </Link>
                )}
              </div>
            ) : null}

            {/* Navigation Links */}
            <div className="p-4 flex-1 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 mb-2">
                Menu Utama
              </p>

              <Link
                href="/"
                onClick={() => setMobileDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  pathname === "/" ? "bg-sky-500/20 text-sky-400 font-bold" : "text-slate-200 hover:bg-white/5"
                }`}
              >
                <span>Home</span>
              </Link>

              {/* Accordion Paket Trip */}
              <div>
                <button
                  type="button"
                  onClick={() => setMobilePackagesAccordion((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-200 hover:bg-white/5 transition"
                >
                  <span>Paket Trip</span>
                  <svg
                    className={`w-4 h-4 transition-transform ${mobilePackagesAccordion ? "rotate-180 text-sky-400" : ""}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m19 9-7 7-7-7" />
                  </svg>
                </button>

                {mobilePackagesAccordion && (
                  <div className="pl-4 pr-1 py-1 space-y-1">
                    {PACKAGE_MENU_ITEMS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileDrawerOpen(false)}
                        className={`block px-3 py-2 rounded-lg text-xs font-medium transition ${
                          pathname === item.href
                            ? "text-sky-400 font-bold bg-white/5"
                            : "text-slate-300 hover:text-white hover:bg-white/5"
                        }`}
                      >
                        {item.title}
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <Link
                href={isHome ? "#destinasi" : "/#destinasi"}
                onClick={() => setMobileDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  pathname.startsWith("/destinasi")
                    ? "bg-sky-500/20 text-sky-400 font-bold"
                    : "text-slate-200 hover:bg-white/5"
                }`}
              >
                <span>Destinasi</span>
              </Link>

              <Link
                href="/artikel"
                onClick={() => setMobileDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  pathname.startsWith("/artikel")
                    ? "bg-sky-500/20 text-sky-400 font-bold"
                    : "text-slate-200 hover:bg-white/5"
                }`}
              >
                <span>Artikel</span>
              </Link>

              <Link
                href="/tentang-kami"
                onClick={() => setMobileDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  pathname === "/tentang-kami"
                    ? "bg-sky-500/20 text-sky-400 font-bold"
                    : "text-slate-200 hover:bg-white/5"
                }`}
              >
                <span>Tentang Kami</span>
              </Link>

              <Link
                href="/contact"
                onClick={() => setMobileDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  pathname === "/contact"
                    ? "bg-sky-500/20 text-sky-400 font-bold"
                    : "text-slate-200 hover:bg-white/5"
                }`}
              >
                <span>Contact</span>
              </Link>
            </div>

            {/* Bottom Actions */}
            <div className="p-4 border-t border-white/10 space-y-2">
              {isLoggedIn ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="w-full py-2.5 px-4 rounded-xl bg-rose-500/20 text-rose-300 font-semibold text-xs hover:bg-rose-500/30 transition text-center disabled:opacity-50"
                >
                  {loggingOut ? "Mengakhiri sesi..." : "Keluar Akun"}
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold text-center transition"
                  >
                    Masuk
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold text-center shadow-xs transition"
                  >
                    Daftar
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default Navbar;
