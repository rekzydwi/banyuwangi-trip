"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { formatIDR } from "@/lib/currency";

interface BookingSummaryItem {
  id: string;
  orderNumber: string;
  tripTitleSnapshot: string;
  departureDateSnapshot: string;
  totalParticipants: number;
  totalAmount: number | string;
  status: "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "EXPIRED";
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "FULLY_PAID";
  createdAt: string;
  trip: {
    id: string;
    title: string;
    slug: string;
    coverImage: string;
    durationLabel: string;
  } | null;
}

interface BookingCounts {
  total: number;
  pendingPayment: number;
  confirmed: number;
  completed: number;
  cancelled: number;
}

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&q=80&auto=format&fit=crop";

export default function AccountOverviewPage() {
  const router = useRouter();
  const { user, loading: authLoading, logout, refreshUser } = useAuth();

  const [bookingCounts, setBookingCounts] = useState<BookingCounts>({
    total: 0,
    pendingPayment: 0,
    confirmed: 0,
    completed: 0,
    cancelled: 0,
  });
  const [recentBookings, setRecentBookings] = useState<BookingSummaryItem[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(true);
  const [dataError, setDataError] = useState<string | null>(null);

  // Edit Profile Modal State
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [updatingProfile, setUpdatingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const openEditModal = () => {
    if (user) {
      setEditName(user.name);
      setEditPhone(user.phone || "");
    }
    setProfileError(null);
    setProfileSuccess(null);
    setIsEditProfileOpen(true);
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || editName.trim().length < 2) {
      setProfileError("Nama minimal 2 karakter.");
      return;
    }
    try {
      setUpdatingProfile(true);
      setProfileError(null);

      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.trim() || null,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(json?.message || "Gagal memperbarui profil akun");
      }

      setProfileSuccess("Profil berhasil diperbarui!");
      await refreshUser();
      setTimeout(() => {
        setIsEditProfileOpen(false);
        setProfileSuccess(null);
      }, 1200);
    } catch (err: unknown) {
      setProfileError(
        err instanceof Error ? err.message : "Terjadi kendala saat memperbarui profil"
      );
    } finally {
      setUpdatingProfile(false);
    }
  };

  // Redirect ke /login jika tidak terautentikasi setelah sesi selesai dimuat
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  // Ambil ringkasan pesanan dari endpoint GET /api/trips/bookings
  useEffect(() => {
    if (!user) return;

    let isSubscribed = true;

    async function fetchAccountData() {
      try {
        setLoadingData(true);
        setDataError(null);

        const res = await fetch("/api/trips/bookings?perPage=50", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        if (!res.ok) {
          if (res.status === 401) {
            router.replace("/login");
            return;
          }
          throw new Error("Gagal mengambil ringkasan pesanan");
        }

        const json = await res.json();
        if (!isSubscribed) return;

        const allBookings: BookingSummaryItem[] = json.data || [];

        // Hitung statistik pesanan secara riil dari data akun
        const counts: BookingCounts = {
          total: json.pagination?.total ?? allBookings.length,
          pendingPayment: allBookings.filter((b) => b.status === "PENDING_PAYMENT").length,
          confirmed: allBookings.filter((b) => b.status === "CONFIRMED").length,
          completed: allBookings.filter((b) => b.status === "COMPLETED").length,
          cancelled: allBookings.filter(
            (b) => b.status === "CANCELLED" || b.status === "EXPIRED"
          ).length,
        };

        setBookingCounts(counts);
        setRecentBookings(allBookings.slice(0, 3));
      } catch (err) {
        if (isSubscribed) {
          setDataError(
            err instanceof Error ? err.message : "Terjadi kendala saat memuat data akun"
          );
        }
      } finally {
        if (isSubscribed) {
          setLoadingData(false);
        }
      }
    }

    fetchAccountData();

    return () => {
      isSubscribed = false;
    };
  }, [user, router]);

  if (authLoading || (!user && !dataError)) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
        <Navbar />
        <main className="flex-1 container-wide py-12 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-3 border-primary-600 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-slate-500 font-medium">Memverifikasi sesi akun...</span>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <Navbar />

      {/* Breadcrumb Header */}
      <section className="bg-white border-b border-slate-200/80 py-3.5">
        <div className="container-wide flex items-center justify-between text-xs text-slate-500">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 flex-wrap">
            <Link href="/" className="hover:text-primary-600 font-medium transition-colors">
              Beranda
            </Link>
            <span>/</span>
            <span className="text-slate-900 font-semibold">Akun Saya</span>
          </nav>

          <Link
            href="/account/bookings"
            className="font-bold text-primary-600 hover:text-primary-700 transition-colors inline-flex items-center"
          >
            <span>Lihat Semua Pesanan</span>
          </Link>
        </div>
      </section>

      {/* Main Container */}
      <main className="flex-1 container-wide py-8 sm:py-10 max-w-5xl">
        <div className="space-y-8">
          {/* Navigasi Tab Internal Akun */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Link
              href="/account"
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-primary-600 text-white shadow-xs transition"
            >
              Ringkasan Akun
            </Link>
            <Link
              href="/account/bookings"
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-primary-600 hover:bg-slate-100 transition"
            >
              Pesanan Saya
              {bookingCounts.total > 0 && (
                <span className="ml-1.5 px-2 py-0.2 rounded-full bg-slate-200 text-slate-700 text-xs">
                  {bookingCounts.total}
                </span>
              )}
            </Link>
          </div>

          {/* 1. Kartu Profil Pengguna */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500 to-sky-600 text-white font-extrabold text-2xl flex items-center justify-center shadow-sm shrink-0">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                    {user.name}
                  </h1>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-200/80">
                    {user.role === "ADMIN" ? "Administrator" : "Wisatawan"}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">{user.email}</p>
                {user.phone ? (
                  <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1 font-mono">
                    <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                    <span>{user.phone}</span>
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400 italic mt-0.5">
                    Nomor telepon belum dicantumkan
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-4 sm:pt-0 border-t sm:border-t-0 border-slate-100">
              <button
                type="button"
                onClick={openEditModal}
                className="btn-secondary text-xs font-semibold py-2.5 px-3.5 rounded-xl cursor-pointer flex items-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
                <span>Ubah Profil</span>
              </button>
              <Link
                href="/account/bookings"
                className="btn-primary text-xs font-bold py-2.5 px-4 rounded-xl shadow-xs"
              >
                Buka Pesanan Saya
              </Link>
            </div>
          </div>

          {/* 2. Kartu Ringkasan Status Pesanan (Riil) */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-primary-600" />
                Ringkasan Pemesanan Anda
              </h2>
              <span className="text-xs text-slate-500 font-medium">
                Data bersumber dari akun aktif
              </span>
            </div>

            {loadingData ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="bg-white rounded-2xl border border-slate-200 p-5 h-24 animate-pulse" />
                ))}
              </div>
            ) : dataError ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                {dataError}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                {/* Total */}
                <Link
                  href="/account/bookings"
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:border-primary-300 hover:shadow-sm transition group"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 group-hover:text-primary-600 transition-colors">
                    Total Pesanan
                  </span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                    {bookingCounts.total}
                  </div>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Semua riwayat pemesanan
                  </span>
                </Link>

                {/* Menunggu Pembayaran */}
                <Link
                  href="/account/bookings?status=PENDING_PAYMENT"
                  className="bg-white rounded-2xl border border-amber-200/80 p-4 sm:p-5 shadow-xs hover:border-amber-400 hover:shadow-sm transition group bg-amber-50/20"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                    Menunggu Bayar
                  </span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-amber-900 mt-1">
                    {bookingCounts.pendingPayment}
                  </div>
                  <span className="text-[11px] text-amber-700/80 mt-0.5 block">
                    Perlu konfirmasi/bayar
                  </span>
                </Link>

                {/* Dikonfirmasi */}
                <Link
                  href="/account/bookings?status=CONFIRMED"
                  className="bg-white rounded-2xl border border-emerald-200/80 p-4 sm:p-5 shadow-xs hover:border-emerald-400 hover:shadow-sm transition group bg-emerald-50/20"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    Dikonfirmasi
                  </span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-emerald-900 mt-1">
                    {bookingCounts.confirmed}
                  </div>
                  <span className="text-[11px] text-emerald-700/80 mt-0.5 block">
                    Jadwal siap berangkat
                  </span>
                </Link>

                {/* Selesai */}
                <Link
                  href="/account/bookings?status=COMPLETED"
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:border-primary-300 hover:shadow-sm transition group"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 group-hover:text-primary-600 transition-colors">
                    Selesai
                  </span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                    {bookingCounts.completed}
                  </div>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Perjalanan telah tuntas
                  </span>
                </Link>
              </div>
            )}
          </div>

          {/* 3. Riwayat Pesanan Terkini (Maks. 3 Item) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-primary-600" />
                Pesanan Terkini
              </h2>
              {recentBookings.length > 0 && (
                <Link
                  href="/account/bookings"
                  className="text-xs font-bold text-primary-600 hover:text-primary-700"
                >
                  Lihat Selengkapnya ({bookingCounts.total})
                </Link>
              )}
            </div>

            {loadingData ? (
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="bg-white rounded-2xl border border-slate-200 p-5 h-28 animate-pulse" />
                ))}
              </div>
            ) : recentBookings.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-lg mx-auto shadow-2xs">
                <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z" />
                  </svg>
                </div>
                <h3 className="text-sm font-bold text-slate-800">Belum Ada Pemesanan Paket Wisata</h3>
                <p className="text-xs text-slate-500 mt-1 mb-4 leading-relaxed">
                  Anda belum memiliki riwayat reservasi trip. Jelajahi pilihan open trip dan private tour kami untuk memulai petualangan di Banyuwangi.
                </p>
                <Link
                  href="/#paket-wisata"
                  className="btn-primary text-xs font-semibold py-2 px-4 rounded-xl shadow-xs"
                >
                  Jelajahi Paket Wisata
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {recentBookings.map((b) => {
                  const tripImage = b.trip?.coverImage || FALLBACK_IMAGE;
                  const formattedDeparture = new Date(b.departureDateSnapshot).toLocaleDateString(
                    "id-ID",
                    {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }
                  );

                  return (
                    <div
                      key={b.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs hover:shadow-xs transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200/80">
                          <Image
                            src={tripImage}
                            alt={b.tripTitleSnapshot}
                            fill
                            sizes="80px"
                            className="object-cover"
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <span className="font-mono text-[11px] font-bold text-slate-500">
                              {b.orderNumber}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                b.status === "CONFIRMED"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : b.status === "PENDING_PAYMENT"
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : b.status === "COMPLETED"
                                  ? "bg-sky-50 text-sky-700 border border-sky-200"
                                  : "bg-slate-100 text-slate-600 border border-slate-200"
                              }`}
                            >
                              {b.status === "PENDING_PAYMENT"
                                ? "Menunggu Bayar"
                                : b.status === "CONFIRMED"
                                ? "Dikonfirmasi"
                                : b.status === "COMPLETED"
                                ? "Selesai"
                                : "Dibatalkan"}
                            </span>
                          </div>

                          <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate leading-snug">
                            {b.tripTitleSnapshot}
                          </h3>

                          <p className="text-xs text-slate-500 mt-0.5">
                            Keberangkatan: <span className="font-semibold text-slate-700">{formattedDeparture}</span> • {b.totalParticipants} Peserta
                          </p>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 shrink-0">
                        <span className="text-xs text-slate-400 block sm:hidden">Total Biaya:</span>
                        <div className="text-sm sm:text-base font-extrabold text-primary-700">
                          {formatIDR(b.totalAmount)}
                        </div>
                        <Link
                          href="/account/bookings"
                          className="text-xs font-semibold text-primary-600 hover:text-primary-700 mt-1 inline-flex items-center"
                        >
                          <span>Rincian di Pesanan</span>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. Tindakan Akun & Logout */}
          <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Keamanan Sesi Akun</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Keluar dari akun Anda untuk mengamankan data pemesanan pada perangkat bersama.
              </p>
            </div>
            <button
              type="button"
              onClick={() => logout("/login")}
              className="btn-secondary !text-rose-600 hover:!bg-rose-50 hover:!border-rose-200 text-xs font-semibold py-2 px-4 rounded-xl cursor-pointer"
            >
              Keluar dari Akun
            </button>
          </div>
        </div>

        {/* Modal Ubah Profil */}
        {isEditProfileOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
          >
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">
                  Ubah Profil Pengguna
                </h3>
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {profileSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold text-center">
                  {profileSuccess}
                </div>
              )}

              {profileError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                  {profileError}
                </div>
              )}

              <form onSubmit={handleUpdateProfile} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Alamat Email (Akun)
                  </label>
                  <input
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Email terikat dengan identitas masuk dan tidak dapat diubah
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nama Lengkap <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Nama lengkap Anda"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nomor WhatsApp / HP
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="Contoh: 08123456789"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Digunakan untuk koordinasi reservasi dan konfirmasi penjemputan
                  </span>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={updatingProfile}
                    className="flex-1 btn-primary text-xs font-bold py-2.5 rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {updatingProfile ? "Menyimpan..." : "Simpan Perubahan"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditProfileOpen(false)}
                    className="btn-secondary text-xs font-semibold py-2.5 px-4 rounded-xl cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
