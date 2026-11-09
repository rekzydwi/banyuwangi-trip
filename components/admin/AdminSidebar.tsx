"use client";

import { useState } from "react";
import Link from "next/link";
import { AdminLogoutButton } from "@/app/admin/AdminLogoutButton";

interface AdminSidebarProps {
  admin: {
    name: string;
    email: string;
  };
  currentPath?: string;
}

export function AdminSidebar({ admin, currentPath = "/admin" }: AdminSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isDashboard = currentPath === "/admin";
  const isTrips = currentPath.startsWith("/admin/trips");
  const isArticles = currentPath.startsWith("/admin/articles");
  const isBookings = currentPath.startsWith("/admin/bookings");

  const navItems = [
    {
      title: "Dashboard",
      href: "/admin",
      active: isDashboard,
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z"
          />
        </svg>
      ),
    },
    {
      title: "Paket Wisata",
      href: "/admin/trips",
      active: isTrips,
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
          />
        </svg>
      ),
    },
    {
      title: "Artikel & CMS",
      href: "/admin/articles",
      active: isArticles,
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 7.5h1.5m-1.5 3h1.5m-7.5 3h7.5m-7.5 3h7.5m3-9h3.375c.621 0 1.125.504 1.125 1.125V18a2.25 2.25 0 0 1-2.25 2.25M16.5 7.5V18a2.25 2.25 0 0 0 2.25 2.25M16.5 7.5V4.875c0-.621-.504-1.125-1.125-1.125H4.125C3.504 3.75 3 4.254 3 4.875V18a2.25 2.25 0 0 0 2.25 2.25h13.5M6 7.5h3v3H6v-3Z"
          />
        </svg>
      ),
    },
    {
      title: "Pemesanan",
      href: "/admin/bookings",
      active: isBookings,
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z"
          />
        </svg>
      ),
    },
  ];

  return (
    <>
      {/* ─── Mobile Top App Bar (Visible only on < md screens) ─── */}
      <header className="md:hidden bg-[#0a1626] border-b border-white/10 px-4 py-3 flex items-center justify-between sticky top-0 z-40 text-white shadow-md">
        <Link href="/admin" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-sky-400 to-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
            TB
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-white text-sm tracking-tight leading-tight">
              Trip <span className="text-sky-400">Banyuwangi</span>
            </span>
            <span className="text-[10px] text-sky-300 font-semibold uppercase tracking-wider">
              Admin Panel
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold text-xs">
            {admin.name.charAt(0).toUpperCase()}
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            {mobileOpen ? (
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            )}
          </button>
        </div>
      </header>

      {/* ─── Mobile Drawer Overlay & Menu (Visible when mobileOpen on < md) ─── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-xs animate-fade-in"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ─── Sidebar Body ─── */}
      <aside
        className={`fixed md:sticky top-0 left-0 bottom-0 z-50 md:z-30 w-72 md:w-64 bg-[#0a1626] border-r border-white/10 shrink-0 flex flex-col transition-transform duration-300 ease-in-out md:translate-x-0 ${
          mobileOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full md:translate-x-0"
        } min-h-screen text-slate-200`}
      >
        {/* Brand Header */}
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <Link href="/admin" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-400 to-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-sky-500/25 group-hover:scale-105 transition-transform shrink-0">
              TB
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-white tracking-tight text-base leading-tight">
                Trip <span className="text-sky-400">Banyuwangi</span>
              </span>
              <span className="text-[10px] font-bold tracking-wider uppercase text-sky-400">
                Admin Control Panel
              </span>
            </div>
          </Link>

          {/* Close button inside mobile drawer */}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup Menu"
            className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Profil Admin Card */}
        <div className="p-3.5 mx-3.5 my-3.5 rounded-xl bg-white/5 border border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0 ring-2 ring-sky-400/30">
            {admin.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate leading-tight">
              {admin.name}
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{admin.email}</p>
            <span className="inline-block mt-1 text-[9px] font-bold uppercase tracking-wider text-sky-300 bg-sky-500/20 border border-sky-400/30 px-1.5 py-0.2 rounded">
              Administrator
            </span>
          </div>
        </div>

        {/* Menu Navigasi Utama */}
        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Menu Utama
          </p>

          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all ${
                item.active
                  ? "bg-sky-500 text-white shadow-md shadow-sky-500/30 font-bold"
                  : "text-slate-300 hover:text-white hover:bg-white/10"
              }`}
            >
              <span className={item.active ? "text-white" : "text-slate-400"}>
                {item.icon}
              </span>
              <span>{item.title}</span>
            </Link>
          ))}

          <p className="px-3 pt-6 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Tautan Luar
          </p>

          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors text-xs sm:text-sm font-medium"
          >
            <svg
              className="w-5 h-5 shrink-0 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
              />
            </svg>
            <span>Lihat Website Beranda</span>
          </Link>
        </nav>

        {/* Footer Sidebar dengan Tombol Logout */}
        <div className="p-3 border-t border-white/10">
          <AdminLogoutButton variant="menu-item" />
        </div>
      </aside>
    </>
  );
}
