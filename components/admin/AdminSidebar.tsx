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
  const isDashboard = currentPath === "/admin";
  const isTrips = currentPath.startsWith("/admin/trips");
  const isArticles = currentPath.startsWith("/admin/articles");
  const isBookings = currentPath.startsWith("/admin/bookings");

  return (
    <aside className="w-full md:w-64 bg-white border-r border-slate-200 shrink-0 flex flex-col">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <Link href="/admin" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-linear-to-br from-emerald-600 to-teal-700 text-lg font-bold text-white shadow-xs">
            B
          </span>
          <div>
            <span className="font-extrabold text-slate-900 tracking-tight text-base">
              Banyuwangi<span className="text-emerald-600">Trip</span>
            </span>
            <span className="block text-[10px] font-semibold tracking-wider uppercase text-emerald-700">
              Admin Panel
            </span>
          </div>
        </Link>
      </div>

      {/* Profil Admin Singkat */}
      <div className="p-4 mx-3 my-3 rounded-xl bg-emerald-50/70 border border-emerald-100/80 flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
          {admin.name.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 truncate">
            {admin.name}
          </p>
          <p className="text-xs text-slate-500 truncate">{admin.email}</p>
        </div>
      </div>

      {/* Menu Navigasi */}
      <nav className="flex-1 px-3 py-2 space-y-1">
        <p className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Menu Utama
        </p>

        {/* Dashboard Link */}
        <Link
          href="/admin"
          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-sm transition-colors ${
            isDashboard
              ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/20"
              : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <svg
            className="w-5 h-5 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z"
            />
          </svg>
          <span>Dashboard</span>
        </Link>

        {/* Paket Wisata Link */}
        <Link
          href="/admin/trips"
          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-sm transition-colors ${
            isTrips
              ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/20"
              : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <svg
            className={`w-5 h-5 shrink-0 ${isTrips ? "text-white" : "text-slate-500"}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
            />
          </svg>
          <span>Paket Wisata</span>
        </Link>

        {/* Artikel Wisata Link */}
        <Link
          href="/admin/articles"
          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-sm transition-colors ${
            isArticles
              ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/20"
              : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <svg
            className={`w-5 h-5 shrink-0 ${isArticles ? "text-white" : "text-slate-500"}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 7.5h1.5m-1.5 3h1.5m-7.5 3h7.5m-7.5 3h7.5m3-9h3.375c.621 0 1.125.504 1.125 1.125V18a2.25 2.25 0 0 1-2.25 2.25M16.5 7.5V18a2.25 2.25 0 0 0 2.25 2.25M16.5 7.5V4.875c0-.621-.504-1.125-1.125-1.125H4.125C3.504 3.75 3 4.254 3 4.875V18a2.25 2.25 0 0 0 2.25 2.25h13.5M6 7.5h3v3H6v-3Z"
            />
          </svg>
          <span>Artikel</span>
        </Link>

        {/* Jadwal Trip Link (Segera Hadir) */}
        <div className="flex items-center justify-between px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors text-sm font-medium">
          <div className="flex items-center gap-3">
            <svg
              className="w-5 h-5 text-slate-500 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5"
              />
            </svg>
            <span>Jadwal Trip</span>
          </div>
          <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
            Segera Hadir
          </span>
        </div>

        {/* Pemesanan Link */}
        <Link
          href="/admin/bookings"
          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-sm transition-colors ${
            isBookings
              ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/20"
              : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <svg
            className={`w-5 h-5 shrink-0 ${isBookings ? "text-white" : "text-slate-500"}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z"
            />
          </svg>
          <span>Pemesanan</span>
        </Link>

        <p className="px-3 pt-5 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Tautan Cepat
        </p>

        <Link
          href="/"
          className="flex items-center gap-3 px-3 py-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/50 transition-colors text-sm font-medium"
        >
          <svg
            className="w-5 h-5 shrink-0"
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
      <div className="p-3 border-t border-slate-200">
        <AdminLogoutButton variant="menu-item" />
      </div>
    </aside>
  );
}
