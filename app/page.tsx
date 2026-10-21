import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SearchBar } from "@/components/SearchBar";
import { TripCard, type TripCardData } from "@/components/TripCard";

export const instant = false;

export const metadata: Metadata = {
  title: "Banyuwangi Trip — Eksplorasi Kawah Ijen, Baluran & Menjangan",
  description:
    "Platform reservasi paket open trip dan private tour terpercaya di Banyuwangi. Saksikan fenomena Blue Fire Kawah Ijen, safari savana Baluran, dan snorkeling Menjangan.",
};

// Fallback data in case of cold start or transient connection
const FALLBACK_TRIPS: TripCardData[] = [
  {
    id: "trip-1",
    slug: "midnight-tour-kawah-ijen-blue-fire",
    title: "Midnight Tour Kawah Ijen & Fenomena Api Biru (Blue Fire)",
    tagline:
      "Saksikan fenomena api biru alami terbesar di dunia dan danau kawah asam toska memukau",
    category: "Gunung & Petualangan",
    durationLabel: "1 Hari (Midnight)",
    meetingPointName: "Stasiun Karangasem / Banyuwangi Kota",
    coverImage:
      "https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=1200&q=80",
    rating: 4.9,
    reviewCount: 38,
    highlights: ["Fenomena Langka Api Biru (Blue Fire)", "Danau Kawah Asam Toska", "Pemandu Lokal Berlisensi"],
    lowestPrice: 350000,
    pricingType: "PER_PERSON",
  },
  {
    id: "trip-2",
    slug: "explore-tn-baluran-africa-van-java",
    title: "Explore Taman Nasional Baluran — Africa van Java",
    tagline:
      "Rasakan sensasi padang savana liar ala Afrika dan ketenangan hutan bakau Pantai Bama",
    category: "Safari & Alam",
    durationLabel: "1 Hari Penuh",
    meetingPointName: "Pusat Kota Banyuwangi / Hotel Tamu",
    coverImage:
      "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80",
    rating: 4.8,
    reviewCount: 24,
    highlights: ["Savana Bekol & Rusa Liar", "Pantai Pasir Putih Bama", "Hutan Musim Evergreen"],
    lowestPrice: 275000,
    pricingType: "PER_PERSON",
  },
  {
    id: "trip-3",
    slug: "snorkeling-pulau-menjangan-tabuhan",
    title: "Underwater Paradise: Snorkeling Pulau Menjangan & Tabuhan",
    tagline:
      "Jelajahi terumbu karang kelas dunia, drop-off spektakuler, dan pasir putih Pulau Tabuhan",
    category: "Pantai & Bahari",
    durationLabel: "1 Hari",
    meetingPointName: "Pantai Grand Watu Dodol (GWD) Banyuwangi",
    coverImage:
      "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80",
    rating: 4.9,
    reviewCount: 19,
    highlights: ["Taman Bawah Laut Menjangan", "Sensasi Kitesurf Pulau Tabuhan", "Alat Snorkeling Lengkap"],
    lowestPrice: 320000,
    pricingType: "PER_PERSON",
  },
];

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
      return FALLBACK_TRIPS;
    }

    return trips.map((trip) => {
      const cheapestTier = trip.packageTiers[0];
      const lowestPrice = cheapestTier
        ? Number(cheapestTier.basePrice)
        : 350000;
      const pricingType = cheapestTier
        ? (cheapestTier.pricingType as "PER_PERSON" | "PER_GROUP")
        : "PER_PERSON";

      const nextSchedule = trip.schedules[0];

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
      };
    });
  } catch (err) {
    console.error("Gagal memuat trips dari database, menggunakan data fallback:", err);
    return FALLBACK_TRIPS;
  }
}

export default async function HomePage() {
  await connection();
  const [user, trips] = await Promise.all([
    getCurrentUser().catch(() => null),
    getFeaturedTrips(),
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50 text-slate-800">
      {/* 1. Header / Navbar */}
      <Navbar user={user} />

      {/* 2. Hero Section */}
      <section className="relative w-full min-h-[520px] md:min-h-[580px] flex items-center justify-center overflow-hidden bg-slate-900">
        {/* Background Hero Image */}
        <Image
          src="https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=85"
          alt="Panorama Alam Pegunungan Banyuwangi"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-45 scale-102"
        />

        {/* Gradient overlays for readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/60 to-transparent" />
        <div className="absolute inset-0 bg-radial from-transparent via-transparent to-slate-950/70" />

        {/* Hero Content */}
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center pt-8 pb-16">
          {/* Highlight Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 backdrop-blur-md mb-6 animate-fade-in">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-xs sm:text-sm font-semibold text-emerald-200">
              Pilihan Paket Wisata Resmi & Terverifikasi Banyuwangi
            </span>
          </div>

          {/* Main Title */}
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-black text-white tracking-tight leading-[1.15]">
            Petualangan Magis di{" "}
            <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
              Sunrise of Java
            </span>
          </h1>

          {/* Subtitle */}
          <p className="mt-5 max-w-2xl mx-auto text-sm sm:text-lg text-slate-200 leading-relaxed font-normal">
            Pesan paket open trip & private tour tanpa khawatir. Saksikan Blue Fire Kawah Ijen, padang savana Baluran, dan biota laut Menjangan bersama pemandu lokal berlisensi.
          </p>

          {/* Quick Badges Row */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-xs sm:text-sm text-slate-300">
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm px-3.5 py-1.5 rounded-full border border-white/10">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>100% Pemandu Lokal Asli</span>
            </div>
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm px-3.5 py-1.5 rounded-full border border-white/10">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>Garansi Kuota Nyata</span>
            </div>
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm px-3.5 py-1.5 rounded-full border border-white/10">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>Kebijakan Refund Transparan</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Search Bar Beneath Hero */}
      <SearchBar />

      {/* 4. Featured Trip Packages */}
      <section id="paket-wisata" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-16 w-full">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-widest">
              <span className="w-6 h-0.5 bg-emerald-600 rounded-full" />
              Paket Unggulan
            </div>
            <h2 className="text-2xl sm:text-4xl font-black text-slate-900 mt-1.5 tracking-tight">
              Eksplorasi Destinasi Terpopuler
            </h2>
            <p className="text-sm text-slate-500 mt-2 max-w-xl">
              Pilihan paket tur terbaik yang telah dikurasi dengan jadwal pasti, fasilitas lengkap, dan jaminan keamanan.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <span className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200/60">
              {trips.length} Paket Siap Dipesan
            </span>
          </div>
        </div>

        {/* Trips Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {trips.map((trip) => (
            <TripCard key={trip.id} trip={trip} />
          ))}
        </div>
      </section>

      {/* 5. Keunggulan Kami (Why Us) */}
      <section id="keunggulan" className="bg-white border-y border-emerald-50 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="text-emerald-700 font-bold text-xs uppercase tracking-widest">
              Standar Kualitas Wisata
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-slate-900 mt-1.5 tracking-tight">
              Mengapa Memilih Banyuwangi Trip?
            </h2>
            <p className="text-sm text-slate-500 mt-2">
              Kami menggabungkan kenyamanan pemesanan digital modern dengan keramahan otentik masyarakat Osing Banyuwangi.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {/* Feature 1 */}
            <div className="p-6 rounded-2xl bg-slate-50 hover:bg-emerald-50/50 border border-slate-100 hover:border-emerald-200/60 transition-all group">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold mb-5 group-hover:scale-110 transition-transform">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                Pemandu Lokal Berlisensi
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Seluruh pemandu kami adalah warga lokal berpengalaman yang menguasai medan, sejarah budaya, dan prosedur pertolongan pertama (P3K).
              </p>
            </div>

            {/* Feature 2 */}
            <div className="p-6 rounded-2xl bg-slate-50 hover:bg-emerald-50/50 border border-slate-100 hover:border-emerald-200/60 transition-all group">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold mb-5 group-hover:scale-110 transition-transform">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                Kebijakan Refund Transparan
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Pembatalan sebelum batas H-10 berhak atas pengembalian dana 100% dari tagihan yang memenuhi syarat secara transparan tanpa potongan tersembunyi.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="p-6 rounded-2xl bg-slate-50 hover:bg-emerald-50/50 border border-slate-100 hover:border-emerald-200/60 transition-all group">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold mb-5 group-hover:scale-110 transition-transform">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                Reservasi Kuota Instan
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Kursi pesanan Anda langsung dikunci secara atomik di sistem database saat checkout, mencegah risiko pembatalan sepihak atau overbooking.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="p-6 rounded-2xl bg-slate-50 hover:bg-emerald-50/50 border border-slate-100 hover:border-emerald-200/60 transition-all group">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold mb-5 group-hover:scale-110 transition-transform">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                Pembayaran Resmi Midtrans
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Dukungan lengkap QRIS, GoPay, dan Virtual Account bank-bank nasional dengan konfirmasi transaksi real-time 24 jam nonstop.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Banner Ajakan Bertualang (CTA) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 p-8 sm:p-14 text-white shadow-xl">
          <div className="relative z-10 max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              Rencanakan Liburan Impian Anda
            </span>
            <h2 className="text-2xl sm:text-4xl font-black mt-2 leading-tight">
              Siap Menyaksikan Keindahan Alam Banyuwangi Hari Ini?
            </h2>
            <p className="mt-4 text-xs sm:text-base text-slate-200 leading-relaxed">
              Daftar akun sekarang untuk mendapatkan penawaran spesial paket open trip dan kemudahan mengatur jadwal keberangkatan Anda.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                href="/register"
                className="px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-md transition-all hover:scale-102"
              >
                Daftar Sebagai Pembeli
              </Link>
              <Link
                href="#paket-wisata"
                className="px-6 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm backdrop-blur-sm transition-all"
              >
                Lihat Semua Paket
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Footer */}
      <Footer />
    </div>
  );
}
