import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, type SessionUser } from "@/lib/auth";
import { AdminLogoutButton } from "./AdminLogoutButton";
import { AdminSidebar } from "@/components/admin/AdminSidebar";

export const metadata = {
  title: "Dashboard Admin | Trip Banyuwangi",
  description: "Panel kendali administrasi paket wisata, jadwal, artikel, dan pemesanan Trip Banyuwangi.",
};

interface DashboardStats {
  totalTrips: number;
  publishedTrips: number;
  totalSchedules: number;
  openSchedules: number;
  totalBookings: number;
  pendingBookings: number;
  confirmedBookings: number;
  pendingApprovals: number;
  totalArticles: number;
  publishedArticles: number;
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

interface RecentBookingSummary {
  id: string;
  orderNumber: string;
  customerName: string;
  tripTitleSnapshot: string;
  totalAmount: number | string;
  status: string;
  approvalStatus: string;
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
  let recentBookings: RecentBookingSummary[] = [];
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
      pendingApprovals,
      totalArticles,
      publishedArticles,
      recent,
      recentB,
    ] = await Promise.all([
      prisma.trip.count(),
      prisma.trip.count({ where: { status: "PUBLISHED" } }),
      prisma.tripSchedule.count(),
      prisma.tripSchedule.count({ where: { status: "OPEN" } }),
      prisma.tripBooking.count(),
      prisma.tripBooking.count({ where: { status: "PENDING_PAYMENT" } }),
      prisma.tripBooking.count({ where: { status: "CONFIRMED" } }),
      prisma.tripBooking.count({ where: { approvalStatus: "PENDING" } }),
      prisma.article.count(),
      prisma.article.count({ where: { status: "PUBLISHED" } }),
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
      prisma.tripBooking.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          tripTitleSnapshot: true,
          totalAmount: true,
          status: true,
          approvalStatus: true,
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
      pendingApprovals,
      totalArticles,
      publishedArticles,
    };
    recentTrips = recent;
    recentBookings = recentB.map((b) => ({
      ...b,
      totalAmount: Number(b.totalAmount),
    }));
  } catch (err) {
    console.error("[AdminDashboard] Gagal memuat ringkasan data database:", err);
    isDbError = true;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row">
      {/* ─── Sidebar Navigasi Admin ─────────────────────────────────────────── */}
      <AdminSidebar admin={admin} currentPath="/admin" />

      {/* ─── Konten Utama Dashboard ────────────────────────────────────────── */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 w-full space-y-7">
        {/* Header Dashboard */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200/80">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
              <span>Admin Control Panel</span>
              <span>•</span>
              <span className="text-sky-600 font-bold">Ringkasan Sistem</span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
              Dashboard Admin
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Selamat datang kembali,{" "}
              <span className="font-bold text-slate-800">{admin.name}</span>. Kelola seluruh operasional wisata Banyuwangi dari sini.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-sky-600"
            >
              <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
              </svg>
              <span>Lihat Website</span>
            </Link>
            <AdminLogoutButton />
          </div>
        </div>

        {/* Notifikasi Status Database jika terjadi kendala */}
        {isDbError && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-800"
          >
            <p className="font-bold">Perhatian Koneksi Database</p>
            <p className="mt-1 text-xs">
              Statistik ringkasan saat ini belum dapat diambil dari database. Pastikan koneksi database aktif untuk melihat data terbaru.
            </p>
          </div>
        )}

        {/* ─── Kartu Statistik Real (Deep Ocean & Sky Blue Theme) ─────────────── */}
        <section aria-labelledby="section-stats-title">
          <div className="flex items-center justify-between mb-3.5">
            <h2 id="section-stats-title" className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Ringkasan Operasional
            </h2>
            <span className="text-xs text-slate-400 font-medium">Data real-time</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {/* Card 1: Paket Wisata */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Paket Wisata
                </span>
                <span className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
                  </svg>
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {stats ? stats.totalTrips : "—"}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {stats ? (
                    <>
                      <span className="font-bold text-sky-600">
                        {stats.publishedTrips} dipublikasikan
                      </span>{" "}
                      dari total paket.
                    </>
                  ) : (
                    <span className="text-amber-700 font-medium">Gagal memuat data.</span>
                  )}
                </p>
              </div>
            </div>

            {/* Card 2: Jadwal Terbuka */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Jadwal Keberangkatan
                </span>
                <span className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5" />
                  </svg>
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {stats ? stats.totalSchedules : "—"}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {stats ? (
                    <>
                      <span className="font-bold text-blue-600">
                        {stats.openSchedules} jadwal aktif
                      </span>{" "}
                      siap dipesan.
                    </>
                  ) : (
                    <span className="text-amber-700 font-medium">Gagal memuat data.</span>
                  )}
                </p>
              </div>
            </div>

            {/* Card 3: Total Pemesanan */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Pemesanan
                </span>
                <span className="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-600 flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />
                  </svg>
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {stats ? stats.totalBookings : "—"}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {stats ? (
                    <>
                      <span className="font-bold text-sky-600">
                        {stats.confirmedBookings} terkonfirmasi
                      </span>
                      {stats.pendingApprovals > 0 && (
                        <span className="ml-1 text-amber-600 font-bold">
                          • {stats.pendingApprovals} butuh review
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-amber-700 font-medium">Gagal memuat data.</span>
                  )}
                </p>
              </div>
            </div>

            {/* Card 4: Artikel CMS */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Artikel & Panduan
                </span>
                <span className="w-10 h-10 rounded-xl bg-slate-800 text-sky-400 flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
                  </svg>
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {stats ? stats.totalArticles : "—"}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {stats ? (
                    <>
                      <span className="font-bold text-sky-600">
                        {stats.publishedArticles} terbit
                      </span>{" "}
                      di katalog publik.
                    </>
                  ) : (
                    <span className="text-amber-700 font-medium">Gagal memuat data.</span>
                  )}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ─── Modul Manajemen Sistem (Cards) ─────────────────────────────────── */}
        <section aria-labelledby="section-modules-title">
          <h2 id="section-modules-title" className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-3.5">
            Pintasan Modul Manajemen
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {/* Modul 1: Manajemen Paket Trip */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between shadow-2xs hover:border-sky-300 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                    Aktif
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">v1.2</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Kelola Paket Wisata
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  Tambah paket open/private trip, kelola tier harga, jadwal, rute, dan fasilitas.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100">
                <Link
                  href="/admin/trips"
                  className="inline-flex items-center text-xs font-bold text-sky-600 hover:text-sky-700 transition"
                >
                  Kelola Paket Wisata
                </Link>
              </div>
            </div>

            {/* Modul 2: Jadwal & Kuota */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between shadow-2xs hover:border-sky-300 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    Aktif
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">v1.1</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Jadwal & Kuota Wisatawan
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  Atur tanggal keberangkatan, kuota kursi, status open/closed, dan batas cutoff.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100">
                <Link
                  href="/admin/trips"
                  className="inline-flex items-center text-xs font-bold text-blue-600 hover:text-blue-700 transition"
                >
                  Buka Kelola Jadwal
                </Link>
              </div>
            </div>

            {/* Modul 3: Manajemen Booking & Review */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between shadow-2xs hover:border-sky-300 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200">
                    Aktif
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">v1.0</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Booking & Pelanggan
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  Daftar transaksi, pembayaran Midtrans, invoice pesanan, dan persetujuan khusus.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100">
                <Link
                  href="/admin/bookings"
                  className="inline-flex items-center text-xs font-bold text-cyan-700 hover:text-cyan-800 transition"
                >
                  Buka Daftar Pesanan
                </Link>
              </div>
            </div>

            {/* Modul 4: Artikel & Panduan Wisata */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between shadow-2xs hover:border-sky-300 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    Aktif
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">v1.2</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Artikel & Panduan
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  Editor konten artikel destinasi, SEO metadata, kuliner, dan tips wisata Banyuwangi.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100">
                <Link
                  href="/admin/articles"
                  className="inline-flex items-center text-xs font-bold text-slate-800 hover:text-sky-600 transition"
                >
                  Kelola Artikel CMS
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ─── Daftar Pesanan Terkini di Database ─────────────────────────────── */}
        <section aria-labelledby="section-recent-bookings-title">
          <div className="flex items-center justify-between mb-3.5">
            <h2 id="section-recent-bookings-title" className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Pesanan Masuk Terkini
            </h2>
            <Link
              href="/admin/bookings"
              className="text-xs font-bold text-sky-600 hover:text-sky-700 transition"
            >
              Lihat Semua Pesanan ({stats?.totalBookings ?? 0})
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            {isDbError ? (
              <div className="p-8 text-center text-slate-500">
                <p className="text-sm font-semibold text-amber-800">
                  Gagal memuat daftar pesanan dari database.
                </p>
              </div>
            ) : recentBookings.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                <p className="text-sm font-medium">Belum ada pesanan masuk di database.</p>
                <p className="text-xs mt-1 text-slate-400">
                  Pesanan yang dibuat oleh wisatawan akan muncul di sini secara real-time.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">No. Order</th>
                      <th className="px-5 py-3.5">Pemesan</th>
                      <th className="px-5 py-3.5">Paket Wisata</th>
                      <th className="px-5 py-3.5">Total Biaya</th>
                      <th className="px-5 py-3.5">Status Booking</th>
                      <th className="px-5 py-3.5">Persetujuan</th>
                      <th className="px-5 py-3.5">Tanggal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentBookings.map((booking) => (
                      <tr key={booking.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-5 py-3.5 font-mono font-bold text-xs text-slate-900">
                          {booking.orderNumber}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-slate-800">
                          {booking.customerName}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 max-w-xs truncate">
                          {booking.tripTitleSnapshot}
                        </td>
                        <td className="px-5 py-3.5 font-bold text-slate-900">
                          Rp {Number(booking.totalAmount).toLocaleString("id-ID")}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold ${
                              booking.status === "CONFIRMED"
                                ? "bg-sky-50 text-sky-700 border border-sky-200"
                                : booking.status === "PENDING_PAYMENT"
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : booking.status === "CANCELLED"
                                    ? "bg-rose-50 text-rose-700 border border-rose-200"
                                    : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {booking.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold ${
                              booking.approvalStatus === "APPROVED"
                                ? "bg-sky-50 text-sky-700 border border-sky-200"
                                : booking.approvalStatus === "REJECTED"
                                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                                  : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {booking.approvalStatus}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(booking.createdAt).toLocaleDateString("id-ID", {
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

        {/* ─── Daftar Paket Wisata Terakhir di Database ──────────────────────── */}
        <section aria-labelledby="section-recent-title">
          <div className="flex items-center justify-between mb-3.5">
            <h2 id="section-recent-title" className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Paket Wisata Terkini di Database
            </h2>
            <Link
              href="/admin/trips"
              className="text-xs font-bold text-sky-600 hover:text-sky-700 transition"
            >
              Kelola Semua Paket
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            {isDbError ? (
              <div className="p-8 text-center text-slate-500">
                <p className="text-sm font-semibold text-amber-800">
                  Gagal memuat daftar paket wisata dari database.
                </p>
              </div>
            ) : recentTrips.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                <p className="text-sm font-medium">Belum ada paket wisata yang terdaftar di database.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Nama Paket Wisata</th>
                      <th className="px-5 py-3.5">Kategori</th>
                      <th className="px-5 py-3.5">Durasi</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Dibuat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentTrips.map((trip) => (
                      <tr key={trip.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-5 py-3.5 font-bold text-slate-900">
                          {trip.title}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 font-medium text-xs">
                            {trip.category}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          {trip.durationLabel}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold ${
                              trip.status === "PUBLISHED"
                                ? "bg-sky-50 text-sky-700 border border-sky-200"
                                : trip.status === "ARCHIVED"
                                  ? "bg-slate-100 text-slate-600 border border-slate-200"
                                  : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {trip.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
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
      <aside className="w-full md:w-64 bg-[#0a1626] shrink-0 p-5 hidden md:block space-y-4">
        <div className="flex items-center gap-2.5 pb-4 border-b border-white/10">
          <div className="w-9 h-9 rounded-xl bg-white/10" />
          <div className="space-y-1.5 flex-1">
            <div className="h-4 w-28 bg-white/15 rounded" />
            <div className="h-2.5 w-16 bg-white/10 rounded" />
          </div>
        </div>
        <div className="h-16 rounded-xl bg-white/5" />
        <div className="space-y-2 pt-2">
          <div className="h-10 rounded-xl bg-sky-500/30" />
          <div className="h-10 rounded-xl bg-white/5" />
          <div className="h-10 rounded-xl bg-white/5" />
        </div>
      </aside>

      {/* Main Content Skeleton */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 w-full space-y-7">
        <div className="flex items-center justify-between pb-5 border-b border-slate-200">
          <div className="space-y-2">
            <div className="h-7 w-48 bg-slate-200 rounded-lg" />
            <div className="h-4 w-72 bg-slate-100 rounded" />
          </div>
          <div className="h-9 w-32 bg-slate-200 rounded-xl" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-32 bg-white rounded-2xl border border-slate-200 p-5" />
          <div className="h-32 bg-white rounded-2xl border border-slate-200 p-5" />
          <div className="h-32 bg-white rounded-2xl border border-slate-200 p-5" />
          <div className="h-32 bg-white rounded-2xl border border-slate-200 p-5" />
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
