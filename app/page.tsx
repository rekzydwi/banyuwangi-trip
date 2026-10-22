import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SearchBar } from "@/components/SearchBar";
import { TripCard, type TripCardData } from "@/components/TripCard";

export const instant = false;

export const metadata: Metadata = {
  title: "Banyuwangi Trip — Eksplorasi Kawah Ijen, Baluran & Menjangan",
  description:
    "Platform reservasi paket open trip dan private tour di Banyuwangi. Saksikan fenomena Blue Fire Kawah Ijen, safari savana Baluran, dan snorkeling Menjangan didampingi pemandu lokal berpengalaman.",
};

async function getFeaturedTrips(): Promise<TripCardData[]> {
  try {
    const trips = await prisma.trip.findMany({
      where: {
        status: "PUBLISHED",
      },
      include: {
        packageTiers: {
          where: { isActive: true },
          orderBy: { basePrice: "asc" },
        },
        schedules: {
          where: {
            status: "OPEN",
            departureDate: { gte: new Date() },
          },
          orderBy: { departureDate: "asc" },
          take: 1,
        },
      },
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }],
      take: 6,
    });

    if (!trips || trips.length === 0) {
      return [];
    }

    return trips.map((trip) => {
      const cheapestTier = trip.packageTiers[0];
      const lowestPrice = cheapestTier
        ? Number(cheapestTier.basePrice)
        : 0;
      const pricingType = cheapestTier
        ? (cheapestTier.pricingType as "PER_PERSON" | "PER_GROUP")
        : "PER_PERSON";

      const nextSchedule = trip.schedules[0];
      const availableSeats = nextSchedule
        ? Math.max(0, nextSchedule.maxQuota - (nextSchedule.bookedCount + nextSchedule.heldCount))
        : undefined;

      return {
        id: trip.id,
        slug: trip.slug,
        title: trip.title,
        tagline: trip.tagline,
        category: trip.category,
        durationLabel: trip.durationLabel,
        meetingPointName: trip.meetingPointName,
        coverImage: trip.coverImage,
        rating: trip.rating,
        reviewCount: trip.reviewCount,
        highlights: trip.highlights,
        lowestPrice,
        pricingType,
        nextDepartureDate: nextSchedule
          ? nextSchedule.departureDate.toISOString()
          : null,
        availableSeats,
      };
    });
  } catch (err) {
    console.error("Gagal memuat paket wisata dari database:", err);
    return [];
  }
}

async function getUpcomingSchedules() {
  try {
    const schedules = await prisma.tripSchedule.findMany({
      where: {
        status: "OPEN",
        departureDate: { gte: new Date() },
        trip: { status: "PUBLISHED" },
      },
      include: {
        trip: {
          select: {
            id: true,
            slug: true,
            title: true,
            coverImage: true,
            category: true,
            durationLabel: true,
            meetingPointName: true,
          },
        },
      },
      orderBy: { departureDate: "asc" },
      take: 4,
    });
    return schedules;
  } catch (err) {
    console.error("Gagal memuat jadwal dari database:", err);
    return [];
  }
}

export default async function HomePage() {
  await connection();
  const [trips, schedules] = await Promise.all([
    getFeaturedTrips(),
    getUpcomingSchedules(),
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      {/* 1. Header / Navbar */}
      <Navbar />

      {/* 2. Hero Section */}
      <section className="relative min-h-[500px] sm:min-h-[560px] lg:min-h-[620px] flex items-center justify-center overflow-hidden bg-slate-950">
        {/* Background Scenic Image */}
        <Image
          src="https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=85"
          alt="Panorama Pegunungan & Alam Banyuwangi"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-40 scale-102"
        />

        {/* Gradient Scrim Overlays */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-primary-950/70" />

        {/* Hero Content */}
        <div className="container-wide relative z-10 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-24 lg:pb-24 text-center">
          {/* Section Kicker Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 backdrop-blur-md mb-4 sm:mb-6 animate-fade-in">
            <span className="w-2 h-2 rounded-full bg-accent-400 animate-pulse" />
            <span className="text-xs sm:text-sm font-semibold text-sky-200">
              Platform Reservasi Paket Wisata Banyuwangi
            </span>
          </div>

          {/* Main Title H1 */}
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-[1.15] mb-4">
            Petualangan Magis di{" "}
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-accent-300 via-primary-300 to-sky-200">
              Sunrise of Java
            </span>
          </h1>

          {/* Subtitle */}
          <p className="text-white/80 text-xs sm:text-sm md:text-base leading-relaxed max-w-2xl mx-auto mb-6 sm:mb-8 font-normal">
            Pesan paket open trip & private tour terkurasi dengan mudah. Saksikan fenomena Blue Fire Kawah Ijen, safari savana Baluran, dan biota laut Menjangan didampingi pemandu lokal berpengalaman.
          </p>

          {/* Hero Action CTA Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 mb-8 sm:mb-10">
            <a
              href="#paket-wisata"
              className="btn-primary text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl shadow-md transition-all active:scale-98"
            >
              Jelajahi Paket Wisata
            </a>
            <a
              href="#keberangkatan"
              className="inline-flex items-center justify-center text-xs sm:text-sm font-semibold px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-sm transition-all"
            >
              Cek Jadwal Terdekat
            </a>
          </div>

          {/* Trust Badges Row */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-6 text-xs sm:text-sm text-slate-300">
            <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-sm px-3 py-1.5 rounded-full border border-white/15">
              <span className="text-accent-400 font-bold">✓</span>
              <span>Pemandu Lokal Berpengalaman</span>
            </div>
            <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-sm px-3 py-1.5 rounded-full border border-white/15">
              <span className="text-accent-400 font-bold">✓</span>
              <span>Sistem Kuota Otomatis</span>
            </div>
            <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-sm px-3 py-1.5 rounded-full border border-white/15">
              <span className="text-accent-400 font-bold">✓</span>
              <span>Kebijakan Pembatalan Terbuka</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Search Bar Beneath Hero */}
      <SearchBar />

      {/* 4. Featured Trip Packages */}
      <section id="paket-wisata" className="container-wide pt-16 sm:pt-20 pb-16 w-full">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 sm:mb-10 gap-4">
          <div>
            <span className="section-kicker bg-primary-50 text-primary-700 border border-primary-200/60 mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
              Paket Wisata Pilihan
            </span>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight mt-1.5">
              Eksplorasi Destinasi Terpopuler
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-xl leading-relaxed">
              Pilihan paket open trip & private tour terkurasi dengan jadwal pasti, fasilitas lengkap, dan panduan rute terencana.
            </p>
          </div>

          {trips.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-primary-700 bg-primary-50 border border-primary-200/60 px-3 py-1.5 rounded-lg shadow-2xs">
                {trips.length} Paket Siap Dipesan
              </span>
            </div>
          )}
        </div>

        {/* Trips Grid: 1 col on mobile (375-430px), 2 cols on tablet (sm >= 640px), 3 cols on desktop (lg >= 1024px) */}
        {trips.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 lg:gap-7">
            {trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-8 sm:p-12 text-center max-w-xl mx-auto shadow-2xs">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3.5">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0l-3-3m3 3l3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
              </svg>
            </div>
            <h3 className="text-base font-bold text-slate-800 mb-1">Belum Ada Paket Wisata Aktif</h3>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed mb-5">
              Paket wisata sedang diperbarui oleh pengelola. Silakan hubungi admin atau periksa kembali dalam beberapa saat.
            </p>
            <a
              href="https://wa.me/6281234567890?text=Halo%20Admin%20BanyuwangiTrip,%20apakah%20ada%20informasi%20paket%20wisata%20terbaru?"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary text-xs font-semibold px-4 py-2 rounded-xl inline-flex items-center gap-2"
            >
              Hubungi Admin via WhatsApp
            </a>
          </div>
        )}
      </section>

      {/* 5. Jadwal Keberangkatan Terdekat */}
      <section id="keberangkatan" className="container-wide py-12 sm:py-16 w-full border-t border-slate-200/70">
        {schedules && schedules.length > 0 ? (
          <>
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 sm:mb-10 gap-4">
              <div>
                <span className="section-kicker bg-amber-50 text-amber-800 border border-amber-200/60 mb-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  Jadwal Siap Berangkat
                </span>
                <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight mt-1.5">
                  Jadwal Keberangkatan Terdekat
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-xl leading-relaxed">
                  Pilihan tanggal open trip terdekat yang tersedia di sistem saat ini.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {schedules.map((item) => {
                const remainingQuota = Math.max(0, item.maxQuota - (item.bookedCount + item.heldCount));
                const formattedDate = new Date(item.departureDate).toLocaleDateString("id-ID", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                });
                return (
                  <div
                    key={item.id}
                    className="card-hover bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between shadow-2xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-primary-50 text-primary-700 border border-primary-200/60">
                          {item.trip.category}
                        </span>
                        <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                          Sisa {remainingQuota} kursi
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 line-clamp-2 mb-2 leading-snug">
                        {item.trip.title}
                      </h3>
                      <div className="flex items-center text-xs text-slate-500 mb-1.5">
                        <svg className="w-3.5 h-3.5 mr-1 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <span>{formattedDate}</span>
                      </div>
                      <div className="flex items-center text-xs text-slate-500">
                        <svg className="w-3.5 h-3.5 mr-1 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        </svg>
                        <span className="truncate">{item.trip.meetingPointName}</span>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-slate-100 mt-4">
                      <Link
                        href={`/trips/${item.trip.slug}`}
                        className="w-full btn-primary text-xs font-bold py-2 rounded-xl block text-center"
                      >
                        Pesan Sekarang
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="bg-gradient-to-r from-primary-50/80 via-sky-50/60 to-slate-50 rounded-2xl border border-primary-100/80 p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.253M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Jadwal Tur Terbuka Secara Fleksibel
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                  Pilih tanggal perjalanan yang Anda inginkan langsung pada halaman detail paket atau diskusikan kebutuhan tur bersama tim kami.
                </p>
              </div>
            </div>
            <a
              href="#paket-wisata"
              className="btn-primary text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl shrink-0 shadow-xs"
            >
              Lihat Pilihan Paket
            </a>
          </div>
        )}
      </section>

      {/* 6. Keunggulan Layanan (Why Us) */}
      <section id="keunggulan" className="bg-white border-y border-slate-200/70 py-16 sm:py-20">
        <div className="container-wide">
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-14">
            <span className="section-kicker bg-primary-50 text-primary-700 border border-primary-200/60 mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
              Kenyamanan Reservasi
            </span>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight mt-1.5">
              Mengapa Memilih Banyuwangi Trip?
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-2 leading-relaxed">
              Kami memadukan kemudahan reservasi digital dengan keramahan dan pemahaman mendalam tentang alam Banyuwangi.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Feature 1 */}
            <div className="p-6 rounded-2xl bg-slate-50/60 hover:bg-primary-50/40 border border-slate-200/80 hover:border-primary-200/80 transition-all group shadow-2xs hover:shadow-md hover:-translate-y-1 duration-300">
              <div className="w-12 h-12 rounded-xl bg-primary-100 text-primary-700 flex items-center justify-center font-bold mb-4 group-hover:scale-105 transition-transform shadow-xs">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z" />
                </svg>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 mb-1.5">
                Pemandu Lokal Berpengalaman
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Seluruh tur didampingi oleh pemandu lokal yang memahami jalur wisata, kondisi medan, serta rute terbaik di Banyuwangi.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="p-6 rounded-2xl bg-slate-50/60 hover:bg-emerald-50/40 border border-slate-200/80 hover:border-emerald-200/80 transition-all group shadow-2xs hover:shadow-md hover:-translate-y-1 duration-300">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold mb-4 group-hover:scale-105 transition-transform shadow-xs">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                </svg>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 mb-1.5">
                Kebijakan Pembatalan Jelas
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Pengajuan pembatalan sebelum batas H-10 berhak atas pengembalian dana 100%, dan pada H-10 sebesar 50% dari biaya yang memenuhi syarat (DP non-refundable).
              </p>
            </div>

            {/* Feature 3 */}
            <div className="p-6 rounded-2xl bg-slate-50/60 hover:bg-amber-50/40 border border-slate-200/80 hover:border-amber-200/80 transition-all group shadow-2xs hover:shadow-md hover:-translate-y-1 duration-300">
              <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold mb-4 group-hover:scale-105 transition-transform shadow-xs">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
                </svg>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 mb-1.5">
                Sistem Kuota Otomatis
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Ketersediaan kuota diproses langsung di sistem saat pemesanan untuk menghindari bentrok jadwal dan overbooking.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="p-6 rounded-2xl bg-slate-50/60 hover:bg-sky-50/40 border border-slate-200/80 hover:border-sky-200/80 transition-all group shadow-2xs hover:shadow-md hover:-translate-y-1 duration-300">
              <div className="w-12 h-12 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold mb-4 group-hover:scale-105 transition-transform shadow-xs">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />
                </svg>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 mb-1.5">
                Pembayaran Digital Terintegrasi
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Mendukung pembayaran melalui QRIS, Virtual Account bank, dan e-wallet melalui payment gateway Midtrans dengan konfirmasi otomatis.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Banner Ajakan Bertualang (CTA) */}
      <section className="container-wide py-14 sm:py-16 w-full">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-primary-900 via-sky-900 to-slate-950 p-8 sm:p-14 text-white shadow-xl shadow-sky-950/10 border border-white/10">
          {/* Ambient Glow */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-primary-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-accent-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-accent-300">
              Rencanakan Perjalanan Anda
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold mt-2 leading-tight tracking-tight">
              Siap Menjelajahi Keindahan Alam Banyuwangi?
            </h2>
            <p className="mt-3.5 text-xs sm:text-base text-slate-200 leading-relaxed font-normal">
              Daftar akun sekarang untuk kemudahan reservasi tiket, melacak status pemesanan, dan konfirmasi instan.
            </p>
            <div className="mt-8 flex flex-wrap gap-3.5">
              <Link
                href="/register"
                className="px-6 py-3 rounded-xl bg-accent-500 hover:bg-accent-400 text-slate-950 font-bold text-xs sm:text-sm shadow-md transition-all active:scale-98"
              >
                Daftar Sebagai Pembeli
              </Link>
              <a
                href="#paket-wisata"
                className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs sm:text-sm backdrop-blur-sm transition-all"
              >
                Lihat Semua Paket
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Footer */}
      <Footer />
    </div>
  );
}
