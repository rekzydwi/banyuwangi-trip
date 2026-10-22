import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, type SessionUser } from "@/lib/auth";
import { AdminLogoutButton } from "./AdminLogoutButton";

export const metadata = {
  title: "Dashboard Admin",
  description: "Panel kendali administrasi paket wisata BanyuwangiTrip.",
};

interface DashboardStats {
  totalTrips: number;
  publishedTrips: number;
  totalSchedules: number;
  openSchedules: number;
  totalBookings: number;
  pendingBookings: number;
  confirmedBookings: number;
}

interface RecentTrip {
  id: string;
  title: string;
  slug: string;
  category: string;
  status: string;
  durationLabel: string;
  createdAt: Date;
}

async function AdminDashboardContent() {
  await connection();

  // ─── Proteksi Server-Side: Wajib Role ADMIN ────────────────────────────────
  let admin: SessionUser;
  try {
    admin = await requireAdmin();
  } catch (error) {
    const isUnauthorized =
      error instanceof Error && error.message === "UNAUTHORIZED";

    if (isUnauthorized) {
      redirect("/login");
    }

    // Jika pengguna bukan ADMIN (misal role BUYER) atau ditangguhkan
    redirect("/");
  }

  // ─── Ambil data ringkasan asli dari database ──────────────────────────────
  let stats: DashboardStats | null = null;
  let recentTrips: RecentTrip[] = [];
  let isDbError = false;

  try {
    const [
      totalTrips,
      publishedTrips,
      totalSchedules,
      openSchedules,
      totalBookings,
      pendingBookings,
      confirmedBookings,
      recent,
    ] = await Promise.all([
      prisma.trip.count(),
      prisma.trip.count({ where: { status: "PUBLISHED" } }),
      prisma.tripSchedule.count(),
      prisma.tripSchedule.count({ where: { status: "OPEN" } }),
      prisma.tripBooking.count(),
      prisma.tripBooking.count({ where: { status: "PENDING_PAYMENT" } }),
      prisma.tripBooking.count({ where: { status: "CONFIRMED" } }),
      prisma.trip.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          slug: true,
          category: true,
          status: true,
          durationLabel: true,
          createdAt: true,
        },
      }),
    ]);

    stats = {
      totalTrips,
      publishedTrips,
      totalSchedules,
      openSchedules,
      totalBookings,
      pendingBookings,
      confirmedBookings,
    };
    recentTrips = recent;
  } catch (err) {
    console.error("[AdminDashboard] Gagal memuat ringkasan data database:", err);
    isDbError = true;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row">
      {/* ─── Sidebar Navigasi Admin ─────────────────────────────────────────── */}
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

          <Link
            href="/admin"
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-emerald-600 text-white font-medium text-sm shadow-sm shadow-emerald-600/20"
          >
            <svg
              className="w-5 h-5"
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

          <div className="flex items-center justify-between px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors text-sm font-medium">
            <div className="flex items-center gap-3">
              <svg
                className="w-5 h-5 text-slate-500"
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
            </div>
            <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
              Segera Hadir
            </span>
          </div>

          <div className="flex items-center justify-between px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors text-sm font-medium">
            <div className="flex items-center gap-3">
              <svg
                className="w-5 h-5 text-slate-500"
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

          <div className="flex items-center justify-between px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors text-sm font-medium">
            <div className="flex items-center gap-3">
              <svg
                className="w-5 h-5 text-slate-500"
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
            </div>
            <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
              Segera Hadir
            </span>
          </div>

          <p className="px-3 pt-5 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Tautan Cepat
          </p>

          <Link
            href="/"
            className="flex items-center gap-3 px-3 py-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/50 transition-colors text-sm font-medium"
          >
            <svg
              className="w-5 h-5"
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

      {/* ─── Konten Utama Dashboard ────────────────────────────────────────── */}
      <main className="flex-1 p-6 md:p-8 lg:p-10 max-w-7xl mx-auto w-full space-y-8">
        {/* Header Dashboard */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
              Dashboard Admin
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Selamat datang kembali,{" "}
              <span className="font-semibold text-slate-800">{admin.name}</span>
              . Kelola seluruh operasional paket wisata BanyuwangiTrip dari sini.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              ← Kembali ke Beranda
            </Link>
            <AdminLogoutButton />
          </div>
        </div>

        {/* Notifikasi Status Database jika terjadi kendala */}
        {isDbError && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
          >
            <p className="font-semibold">Perhatian Koneksi Database</p>
            <p className="mt-1">
              Statistik ringkasan saat ini belum dapat diambil dari database.
              Pastikan koneksi database aktif untuk melihat data terbaru.
            </p>
          </div>
        )}

        {/* ─── Kartu Statistik Real (Tanpa Data Palsu) ───────────────────────── */}
        <section aria-labelledby="section-stats-title">
          <h2
            id="section-stats-title"
            className="text-base font-bold text-slate-900 mb-4"
          >
            Ringkasan Operasional
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Card 1: Paket Wisata */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Paket Wisata
                </span>
                <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <svg
                    className="w-5 h-5"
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
                </span>
              </div>
              <div className="mt-4">
                <div className="text-3xl font-extrabold text-slate-900 tracking-tight">
                  {stats ? (
                    stats.totalTrips
                  ) : (
                    <span
                      className="text-slate-400 font-normal text-2xl"
                      title="Gagal memuat data dari database"
                    >
                      —
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {stats ? (
                    <>
                      <span className="font-semibold text-emerald-700">
                        {stats.publishedTrips} dipublikasikan
                      </span>{" "}
                      dari total paket wisata terdaftar.
                    </>
                  ) : (
                    <span className="text-amber-700 font-medium">
                      Gagal memuat data paket wisata.
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Card 2: Jadwal Terbuka */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Jadwal Keberangkatan
                </span>
                <span className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
                  <svg
                    className="w-5 h-5"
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
                </span>
              </div>
              <div className="mt-4">
                <div className="text-3xl font-extrabold text-slate-900 tracking-tight">
                  {stats ? (
                    stats.totalSchedules
                  ) : (
                    <span
                      className="text-slate-400 font-normal text-2xl"
                      title="Gagal memuat data dari database"
                    >
                      —
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {stats ? (
                    <>
                      <span className="font-semibold text-teal-700">
                        {stats.openSchedules} jadwal terbuka
                      </span>{" "}
                      untuk pemesanan wisatawan.
                    </>
                  ) : (
                    <span className="text-amber-700 font-medium">
                      Gagal memuat data jadwal trip.
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Card 3: Total Pemesanan */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Total Pemesanan
                </span>
                <span className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <svg
                    className="w-5 h-5"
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
                </span>
              </div>
              <div className="mt-4">
                <div className="text-3xl font-extrabold text-slate-900 tracking-tight">
                  {stats ? (
                    stats.totalBookings
                  ) : (
                    <span
                      className="text-slate-400 font-normal text-2xl"
                      title="Gagal memuat data dari database"
                    >
                      —
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {stats ? (
                    <>
                      <span className="font-semibold text-emerald-600">
                        {stats.confirmedBookings} lunas/terkonfirmasi
                      </span>
                      , {stats.pendingBookings} menunggu pembayaran.
                    </>
                  ) : (
                    <span className="text-amber-700 font-medium">
                      Gagal memuat data pemesanan.
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ─── Status Pengelolaan & Rute API Backend ─────────────────────────── */}
        <section aria-labelledby="section-modules-title">
          <h2
            id="section-modules-title"
            className="text-base font-bold text-slate-900 mb-4"
          >
            Modul Manajemen Sistem
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Modul 1: Manajemen Paket Trip */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-xs">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                    Backend API Siap
                  </span>
                  <span className="text-xs text-slate-400">v1.0</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Kelola Paket Wisata
                </h3>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Menambah paket open trip/private tour, mengatur harga tier,
                  itinerary perjalanan, fasilitas, dan foto destinasi.
                </p>
                <div className="mt-3 text-[11px] font-mono text-slate-400 bg-slate-50 p-2 rounded-lg">
                  API: /api/admin/trips
                </div>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100">
                <span className="inline-flex items-center text-xs font-semibold text-slate-400 cursor-not-allowed">
                  Halaman UI Formulir Segera Hadir →
                </span>
              </div>
            </div>

            {/* Modul 2: Manajemen Jadwal Keberangkatan */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-xs">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-100 text-teal-800">
                    Backend API Siap
                  </span>
                  <span className="text-xs text-slate-400">v1.0</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Jadwal & Kuota Wisatawan
                </h3>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Mengatur tanggal keberangkatan open trip, kuota peserta
                  maksimal, batas booking, serta status keberangkatan.
                </p>
                <div className="mt-3 text-[11px] font-mono text-slate-400 bg-slate-50 p-2 rounded-lg">
                  API: /api/admin/trips/[id]/schedules
                </div>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100">
                <span className="inline-flex items-center text-xs font-semibold text-slate-400 cursor-not-allowed">
                  Halaman UI Kalender Segera Hadir →
                </span>
              </div>
            </div>

            {/* Modul 3: Manajemen Booking & Review Pembayaran */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-xs">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800">
                    Backend API Siap
                  </span>
                  <span className="text-xs text-slate-400">v1.0</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Pemesanan & Validasi
                </h3>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Memantau pesanan masuk, status pembayaran Midtrans, daftar
                  peserta tiap jadwal, serta memproses persetujuan booking.
                </p>
                <div className="mt-3 text-[11px] font-mono text-slate-400 bg-slate-50 p-2 rounded-lg">
                  API: /api/admin/trips/bookings
                </div>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100">
                <span className="inline-flex items-center text-xs font-semibold text-slate-400 cursor-not-allowed">
                  Halaman UI Daftar Order Segera Hadir →
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ─── Daftar Paket Wisata Terakhir di Database ──────────────────────── */}
        <section aria-labelledby="section-recent-title">
          <h2
            id="section-recent-title"
            className="text-base font-bold text-slate-900 mb-4"
          >
            Paket Wisata Terkini di Database
          </h2>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {isDbError ? (
              <div className="p-8 text-center text-slate-500">
                <p className="text-sm font-semibold text-amber-800">
                  Gagal memuat daftar paket wisata dari database.
                </p>
                <p className="text-xs mt-1 text-slate-400">
                  Terjadi kendala saat membaca data paket wisata. Silakan periksa
                  koneksi database Anda atau muat ulang halaman.
                </p>
              </div>
            ) : recentTrips.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                <p className="text-sm">
                  Belum ada paket wisata yang terdaftar di database.
                </p>
                <p className="text-xs mt-1 text-slate-400">
                  Paket wisata baru dapat ditambahkan melalui endpoint API admin
                  atau modul formulir berikutnya.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3.5">Nama Paket Wisata</th>
                      <th className="px-6 py-3.5">Kategori</th>
                      <th className="px-6 py-3.5">Durasi</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5">Dibuat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentTrips.map((trip) => (
                      <tr key={trip.id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-4 font-semibold text-slate-900">
                          {trip.title}
                        </td>
                        <td className="px-6 py-4 text-slate-600">
                          {trip.category}
                        </td>
                        <td className="px-6 py-4 text-slate-600">
                          {trip.durationLabel}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              trip.status === "PUBLISHED"
                                ? "bg-emerald-100 text-emerald-800"
                                : trip.status === "ARCHIVED"
                                  ? "bg-slate-100 text-slate-700"
                                  : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {trip.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-500">
                          {new Date(trip.createdAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

function AdminDashboardSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row animate-pulse">
      {/* Sidebar Skeleton */}
      <aside className="w-full md:w-64 bg-white border-r border-slate-200 shrink-0 p-5 hidden md:block space-y-4">
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-slate-200" />
          <div className="space-y-1.5 flex-1">
            <div className="h-4 w-28 bg-slate-200 rounded" />
            <div className="h-2.5 w-16 bg-slate-100 rounded" />
          </div>
        </div>
        <div className="h-16 rounded-xl bg-slate-100" />
        <div className="space-y-2 pt-2">
          <div className="h-10 rounded-xl bg-slate-200" />
          <div className="h-10 rounded-xl bg-slate-100" />
          <div className="h-10 rounded-xl bg-slate-100" />
        </div>
      </aside>

      {/* Main Content Skeleton */}
      <main className="flex-1 p-6 md:p-8 lg:p-10 max-w-7xl mx-auto w-full space-y-8">
        <div className="flex items-center justify-between pb-6 border-b border-slate-200">
          <div className="space-y-2">
            <div className="h-7 w-48 bg-slate-200 rounded-lg" />
            <div className="h-4 w-72 bg-slate-100 rounded" />
          </div>
          <div className="h-9 w-32 bg-slate-200 rounded-xl" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="h-36 bg-white rounded-2xl border border-slate-200 p-6" />
          <div className="h-36 bg-white rounded-2xl border border-slate-200 p-6" />
          <div className="h-36 bg-white rounded-2xl border border-slate-200 p-6" />
        </div>

        <div className="h-64 bg-white rounded-2xl border border-slate-200" />
      </main>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<AdminDashboardSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
