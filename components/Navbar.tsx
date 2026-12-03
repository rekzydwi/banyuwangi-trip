"use client";

import Link from "next/link";
import { useState, useRef, useEffect, useCallback, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { BrandLogo } from "@/components/BrandLogo";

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

  const headerClasses = isHome
    ? scrolled
      ? "fixed top-0 inset-x-0 z-50 bg-[#1B3A4B]/95 backdrop-blur-md shadow-md border-b border-[#274454] transition-all duration-300 text-white"
      : "absolute top-0 inset-x-0 z-50 bg-transparent border-none transition-all duration-300 text-white"
    : "sticky top-0 z-50 w-full bg-[#1B3A4B] border-b border-[#274454] shadow-md transition-all duration-300 text-white";

  return (
    <>
      <header className={headerClasses}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
          {/* ─── 1. Brand Logo (Left) ─── */}
          <BrandLogo variant="light" />

          {/* ─── 2. Desktop Navigation Menu (Center) ─── */}
          <nav className="hidden lg:flex items-center gap-1 xl:gap-2 mx-auto" aria-label="Navigasi Utama">
            {/* Home */}
            <Link
              href="/"
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                pathname === "/"
                  ? "text-[#3B9ECF] font-bold"
                  : "text-[#E2EAF0] hover:text-[#3B9ECF]"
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
                    ? "text-[#3B9ECF] font-bold"
                    : "text-[#E2EAF0] hover:text-[#3B9ECF]"
                }`}
                aria-expanded={packagesOpen}
                aria-haspopup="true"
              >
                <span>Paket Trip</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    packagesOpen ? "rotate-180 text-[#3B9ECF]" : "text-[#8299A5]"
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
                <div className="absolute left-1/2 -translate-x-1/2 mt-2 w-80 rounded-2xl p-3 z-50 animate-fade-in bg-[#1B3A4B] border border-[#274454] shadow-2xl text-white">
                  <div className="px-3 py-2 border-b border-[#274454] mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#3B9ECF]">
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
                            ? "bg-[#274454] text-[#3B9ECF] font-bold"
                            : "hover:bg-[#274454] text-[#E2EAF0]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold transition-colors group-hover:text-[#3B9ECF]">
                            {item.title}
                          </span>
                          {item.badge && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-[#3B9ECF]/20 text-[#3B9ECF] border border-[#3B9ECF]/30">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] mt-0.5 line-clamp-1 leading-snug text-[#8299A5]">
                          {item.desc}
                        </p>
                      </Link>
                    ))}
                  </div>
                  <div className="pt-2 mt-2 border-t border-[#274454]">
                    <Link
                      href="/packages"
                      onClick={() => setPackagesOpen(false)}
                      className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-[#3B9ECF] hover:bg-[#274454] transition-colors"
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
                  ? "text-[#3B9ECF] font-bold"
                  : "text-[#E2EAF0] hover:text-[#3B9ECF]"
              }`}
            >
              Destinasi
            </Link>

            {/* Artikel */}
            <Link
              href="/artikel"
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                pathname.startsWith("/artikel")
                  ? "text-[#3B9ECF] font-bold"
                  : "text-[#E2EAF0] hover:text-[#3B9ECF]"
              }`}
            >
              Artikel
            </Link>

            {/* Tentang Kami */}
            <Link
              href="/tentang-kami"
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                pathname === "/tentang-kami"
                  ? "text-[#3B9ECF] font-bold"
                  : "text-[#E2EAF0] hover:text-[#3B9ECF]"
              }`}
            >
              Tentang Kami
            </Link>

            {/* Contact */}
            <Link
              href="/contact"
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                pathname === "/contact"
                  ? "text-[#3B9ECF] font-bold"
                  : "text-[#E2EAF0] hover:text-[#3B9ECF]"
              }`}
            >
              Contact
            </Link>
          </nav>

          {/* ─── 3. Desktop Right Side Action (Auth: Masuk / Daftar OR User Menu) ─── */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            {isAuthLoading ? (
              <div className="h-9 w-28 rounded-xl animate-pulse bg-white/10" />
            ) : isLoggedIn && user ? (
              <div className="relative" ref={userDropdownRef}>
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen((v) => !v)}
                  className="flex items-center gap-2.5 p-1 pl-1.5 pr-3 rounded-full transition-all duration-200 cursor-pointer border border-[#274454] bg-[#274454]/80 hover:bg-[#274454] hover:border-[#3B9ECF]/60 text-white shadow-xs"
                  aria-expanded={userDropdownOpen}
                  aria-haspopup="true"
                  title={`Akun: ${user.name}`}
                >
                  <div className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs bg-[#3B9ECF] text-white ring-2 ring-[#3B9ECF]/30">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-xs font-semibold max-w-[120px] truncate text-white">
                    {user.name}
                  </span>
                  <svg
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      userDropdownOpen ? "rotate-180" : ""
                    } text-[#8299A5]`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m19 9-7 7-7-7" />
                  </svg>
                </button>

                {/* Dropdown Menu User */}
                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl shadow-2xl py-1 z-50 animate-fade-in divide-y bg-[#1B3A4B] border border-[#274454] text-white divide-[#274454]">
                    <div className="flex items-center gap-3 px-4 py-3 bg-[#274454]/60">
                      <div className="w-9 h-9 rounded-full bg-[#3B9ECF] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-2xs">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate leading-tight text-white">
                          {user.name}
                        </p>
                        <p className="text-[11px] truncate mt-0.5 text-[#8299A5]">
                          {user.email}
                        </p>
                        <span className="inline-block mt-1 text-[9px] font-bold uppercase tracking-wider text-[#3B9ECF] bg-[#1B3A4B] border border-[#3B9ECF]/30 px-1.5 py-0.2 rounded">
                          Role: {user.role}
                        </span>
                      </div>
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      {user.role === "ADMIN" && (
                        <Link
                          href="/admin"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-[#E2EAF0] hover:bg-[#274454] hover:text-[#3B9ECF]"
                        >
                          <svg className="w-4 h-4 text-[#3B9ECF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
                          </svg>
                          <span>Dashboard Admin</span>
                        </Link>
                      )}

                      <Link
                        href="/account"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-[#E2EAF0] hover:bg-[#274454] hover:text-[#3B9ECF]"
                      >
                        <svg className="w-4 h-4 text-[#8299A5]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                        </svg>
                        <span>Akun Saya</span>
                      </Link>

                      <Link
                        href="/account/bookings"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-[#E2EAF0] hover:bg-[#274454] hover:text-[#3B9ECF]"
                      >
                        <svg className="w-4 h-4 text-[#8299A5]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z" />
                        </svg>
                        <span>Pesanan Saya</span>
                      </Link>

                      <Link
                        href="/packages"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-[#E2EAF0] hover:bg-[#274454] hover:text-[#3B9ECF]"
                      >
                        <svg className="w-4 h-4 text-[#8299A5]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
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
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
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
                  className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition active:scale-95 text-white hover:text-[#3B9ECF] hover:bg-white/10 border border-[#274454] bg-[#274454]/60"
                >
                  Masuk
                </Link>
                <a
                  href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"}?text=Halo%20Banyuwangi%20Trip`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2 rounded-full text-xs sm:text-sm font-semibold bg-[#3B9ECF] hover:bg-[#2b84b2] text-white shadow-xs hover:shadow transition active:scale-95 inline-flex items-center gap-1.5"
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
                className="w-8 h-8 rounded-full bg-[#3B9ECF] text-white flex items-center justify-center font-bold text-xs shrink-0 ring-2 ring-[#3B9ECF]/40"
              >
                {user.name.charAt(0).toUpperCase()}
              </button>
            ) : (
              <Link
                href="/login"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold transition text-white hover:text-[#3B9ECF] bg-[#274454] border border-[#274454]"
              >
                Masuk
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="p-2 rounded-xl transition cursor-pointer text-white hover:bg-white/10"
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

          <div className="fixed inset-y-0 right-0 w-full max-w-sm bg-[#1B3A4B] border-l border-[#274454] shadow-2xl flex flex-col z-10 text-white overflow-y-auto">
            {/* Header Drawer */}
            <div className="p-4 border-b border-[#274454] flex items-center justify-between">
              <BrandLogo variant="light" size="sm" asLink={false} />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[#8299A5] hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="Tutup menu"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* User Profile Card Mobile (if logged in) */}
            {isLoggedIn && user ? (
              <div className="p-4 border-b border-[#274454] bg-[#274454]/60 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#3B9ECF] text-white flex items-center justify-center font-bold text-base shrink-0 shadow-xs">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate">{user.name}</p>
                    <p className="text-xs text-[#8299A5] truncate">{user.email}</p>
                    <span className="inline-block mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#3B9ECF] bg-[#1B3A4B] border border-[#3B9ECF]/30 px-1.5 py-0.2 rounded">
                      {user.role}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Link
                    href="/account"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="p-2 rounded-xl bg-[#1B3A4B] border border-[#274454] hover:bg-[#203846] text-center text-xs font-semibold text-[#E2EAF0] transition"
                  >
                    Akun Saya
                  </Link>
                  <Link
                    href="/account/bookings"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="p-2 rounded-xl bg-[#1B3A4B] border border-[#274454] hover:bg-[#203846] text-center text-xs font-semibold text-[#E2EAF0] transition"
                  >
                    Pesanan Saya
                  </Link>
                </div>

                {user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="block w-full py-2 px-3 rounded-xl bg-[#3B9ECF] hover:bg-[#2b84b2] text-white font-bold text-xs text-center shadow-xs transition"
                  >
                    Dashboard Admin
                  </Link>
                )}
              </div>
            ) : null}

            {/* Navigation Links */}
            <div className="p-4 flex-1 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8299A5] px-3 mb-2">
                Menu Utama
              </p>

              <Link
                href="/"
                onClick={() => setMobileDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  pathname === "/" ? "bg-[#274454] text-[#3B9ECF] font-bold border-l-4 border-[#3B9ECF]" : "text-[#E2EAF0] hover:bg-[#274454]"
                }`}
              >
                <span>Home</span>
              </Link>

              {/* Accordion Paket Trip */}
              <div>
                <button
                  type="button"
                  onClick={() => setMobilePackagesAccordion((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold text-[#E2EAF0] hover:bg-[#274454] transition"
                >
                  <span>Paket Trip</span>
                  <svg
                    className={`w-4 h-4 transition-transform ${mobilePackagesAccordion ? "rotate-180 text-[#3B9ECF]" : "text-[#8299A5]"}`}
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
                            ? "text-[#3B9ECF] font-bold bg-[#274454]"
                            : "text-[#8299A5] hover:text-white hover:bg-[#274454]"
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
                    ? "bg-[#274454] text-[#3B9ECF] font-bold border-l-4 border-[#3B9ECF]"
                    : "text-[#E2EAF0] hover:bg-[#274454]"
                }`}
              >
                <span>Destinasi</span>
              </Link>

              <Link
                href="/artikel"
                onClick={() => setMobileDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  pathname.startsWith("/artikel")
                    ? "bg-[#274454] text-[#3B9ECF] font-bold border-l-4 border-[#3B9ECF]"
                    : "text-[#E2EAF0] hover:bg-[#274454]"
                }`}
              >
                <span>Artikel</span>
              </Link>

              <Link
                href="/tentang-kami"
                onClick={() => setMobileDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  pathname === "/tentang-kami"
                    ? "bg-[#274454] text-[#3B9ECF] font-bold border-l-4 border-[#3B9ECF]"
                    : "text-[#E2EAF0] hover:bg-[#274454]"
                }`}
              >
                <span>Tentang Kami</span>
              </Link>

              <Link
                href="/contact"
                onClick={() => setMobileDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  pathname === "/contact"
                    ? "bg-[#274454] text-[#3B9ECF] font-bold border-l-4 border-[#3B9ECF]"
                    : "text-[#E2EAF0] hover:bg-[#274454]"
                }`}
              >
                <span>Contact</span>
              </Link>
            </div>

            {/* Bottom Actions */}
            <div className="p-4 border-t border-[#274454] space-y-2">
              {isLoggedIn ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="w-full py-2.5 px-4 rounded-xl bg-rose-500/15 text-rose-300 font-semibold text-xs hover:bg-rose-500/25 border border-rose-500/30 transition text-center disabled:opacity-50 cursor-pointer"
                >
                  {loggingOut ? "Mengakhiri sesi..." : "Keluar Akun"}
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="py-2.5 px-3 rounded-xl bg-[#274454] hover:bg-[#203846] border border-[#274454] text-white text-xs font-semibold text-center transition"
                  >
                    Masuk
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="py-2.5 px-3 rounded-xl bg-[#3B9ECF] hover:bg-[#2b84b2] text-white text-xs font-bold text-center shadow-xs transition"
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
