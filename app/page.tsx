import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { TripCard, type TripCardData } from "@/components/TripCard";
import { getPublishedArticles } from "@/lib/article-db";

export const instant = false;

export const metadata: Metadata = {
  title: "Tripture — fine more experience | Paket Wisata Banyuwangi",
  description:
    "Rasakan petualangan terbaik di Banyuwangi bersama Tripture. Jelajahi keindahan alam, budaya, dan kuliner khas Banyuwangi dengan panduan terpercaya.",
};

// ─── Fetch Featured Real Packages from Database ─────────────────────────────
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
      const lowestPrice = cheapestTier ? Number(cheapestTier.basePrice) : 0;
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
        nextDepartureDate: nextSchedule ? nextSchedule.departureDate.toISOString() : null,
        availableSeats,
      };
    });
  } catch (err) {
    console.error("Gagal memuat paket wisata dari database:", err);
    return [];
  }
}

// ─── WhatsApp Icon ────────────────────────────────────────────────────────────
function WhatsAppIcon({ className = "w-4 h-4 shrink-0" }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

// ─── 3 Core Values Data (Matching Reference Page 1) ───────────────────────────
const CORE_VALUES = [
  {
    title: "Customer-Centric Approach",
    desc: "Setiap pelanggan kami layani dengan dedikasi dan perhatian penuh terhadap kenyamanan dan kepuasan.",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
      </svg>
    ),
  },
  {
    title: "Authenticity",
    desc: "Kami menampilkan keindahan dan kekayaan alam Banyuwangi secara autentik dan jujur.",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
      </svg>
    ),
  },
  {
    title: "Sustainability",
    desc: "Kami mendukung pariwisata yang berkelanjutan dan bertanggung jawab terhadap alam.",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582" />
      </svg>
    ),
  },
];

// ─── 3 Top Destinations Data (Matching Reference Page 2) ──────────────────────
const TOP_DESTINATIONS = [
  {
    name: "KAWAH IJEN",
    desc: "Kawah Ijen Banyuwangi: Pesona Blue Fire dan Danau Kawah yang Mendunia",
    image: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?auto=format&fit=crop&w=800&q=80",
    href: "/destinasi",
  },
  {
    name: "PULAU TABUHAN",
    desc: "Temukan Pesona Laut Biru dan Keindahan Bawah Laut di Pulau Tabuhan",
    image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80",
    href: "/destinasi",
  },
  {
    name: "PULAU MENJANGAN",
    desc: "Jelajahi Laut Jernih dan Pesona Bawah Laut yang Menakjubkan di Pulau Menjangan",
    image: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=800&q=80",
    href: "/destinasi",
  },
];

// ─── 3 Testimonials Data (Matching Reference Page 2) ──────────────────────────
const TESTIMONIALS = [
  {
    name: "Budi",
    year: "2025",
    initial: "B",
    quote: "Pelayanan top, guide sangat informatif. Recommended banget!",
  },
  {
    name: "Lia",
    year: "2025",
    initial: "L",
    quote: "Terimakasih Tripture Keren Banget, best trip di banyuwangi selama 3 hari ini.",
  },
  {
    name: "Lita",
    year: "2025",
    initial: "L",
    quote: "Best Trip! Servicnya Tripture Dokumentasi nya suka banget.",
  },
];

export default async function HomePage() {
  await connection();
  const [trips, articleResult] = await Promise.all([
    getFeaturedTrips(),
    getPublishedArticles({ perPage: 3, sort: "newest" }),
  ]);
  const articles = articleResult.articles;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      {/* ─── 1. Header / Navbar (Transparent on Hero) ─── */}
      <Navbar />

      {/* ─── 2. Hero Section ("fine more experience") ─── */}
      <section className="relative min-h-[92vh] sm:min-h-screen flex items-center overflow-hidden bg-[#0a1e38]">
        {/* Scenic Kawah Ijen / Coastal Mountain Backdrop */}
        <Image
          src="https://images.unsplash.com/photo-1544644181-1484b3fdfc62?auto=format&fit=crop&w=2400&q=85"
          alt="fine more experience - Banyuwangi"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />

        {/* Soft Vignette Overlay */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/25 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a1e38]/70 via-transparent to-black/20 pointer-events-none" />

        {/* Hero Content (Strictly matching reference) */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full pt-32 pb-20 sm:py-36">
          <div className="max-w-2xl text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[#3B9ECF] text-xs font-bold uppercase tracking-wider mb-5 animate-fade-in-up">
              <span className="w-2 h-2 rounded-full bg-[#3B9ECF] animate-pulse" />
              <span>Tripture Experience Banyuwangi</span>
            </div>

            <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-[76px] font-extrabold text-white tracking-tight leading-[1.08] mb-6 drop-shadow-md font-sans animate-fade-in-up">
              fine more experience
            </h1>

            <p className="text-sm sm:text-base md:text-lg text-[#E2EAF0] leading-relaxed mb-8 font-normal drop-shadow-xs max-w-xl animate-fade-in-up">
              Rasakan petualangan terbaik di Banyuwangi bersama Tripture. Jelajahi keindahan alam, budaya, dan kuliner khas Banyuwangi dengan panduan terpercaya.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 sm:gap-4 animate-fade-in-up">
              <a
                href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"}?text=Halo%20Tripture,%20saya%20ingin%20konsultasi%20paket%20wisata`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 sm:px-7 sm:py-3 rounded-full bg-[#3B9ECF] hover:bg-[#2b84b2] text-white font-bold text-xs sm:text-sm transition-all duration-300 shadow-lg shadow-[#3B9ECF]/25 hover:shadow-xl hover:shadow-[#3B9ECF]/40 hover:-translate-y-0.5 active:translate-y-0"
              >
                <WhatsAppIcon className="w-4 h-4 text-white" />
                <span>Konsultasi WhatsApp</span>
              </a>
              <Link
                href="/packages"
                className="inline-flex items-center justify-center px-6 py-2.5 sm:px-7 sm:py-3 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/30 backdrop-blur-md font-bold text-xs sm:text-sm transition-all duration-300 shadow-sm hover:-translate-y-0.5 active:translate-y-0"
              >
                <span>Lihat Paket Wisata</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Right Floating Badge: Authentic Verified Travel Seal */}
        <div className="absolute bottom-6 sm:bottom-8 right-4 sm:right-8 lg:right-12 z-20 animate-float hidden sm:block">
          <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white/95 backdrop-blur-md border border-[#E2EAF0] shadow-xl shadow-slate-900/15 text-[#1B3A4B] hover:scale-102 transition-transform">
            <div className="w-10 h-10 rounded-xl bg-[#F3F8FA] border border-[#E2EAF0] text-[#3B9ECF] flex items-center justify-center shrink-0 shadow-2xs">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-extrabold text-[#1B3A4B] tracking-tight">10.000+ Wisatawan</span>
                <span className="inline-flex items-center text-[11px] font-bold text-amber-500">
                  ★ 4.9
                </span>
              </div>
              <p className="text-[11px] text-[#8299A5] font-medium">Tur Resmi Banyuwangi</p>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 3. Section "Kenapa Memilih Trip Banyuwangi?" with Topographic Waves ─── */}
      <section className="relative py-20 sm:py-28 bg-gradient-to-b from-[#F3F8FA] via-white to-[#F3F8FA] text-[#1B3A4B] border-y border-[#E2EAF0] overflow-hidden">
        {/* Topographic Contour Elevation Overlay (Soft Sky Blue) */}
        <div className="absolute inset-0 opacity-20 pointer-events-none">
          <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" viewBox="0 0 1440 600">
            <path d="M-100,100 C200,20 400,220 700,110 C1000,0 1200,180 1540,90" fill="none" stroke="#3B9ECF" strokeWidth="1.5" />
            <path d="M-100,180 C220,100 420,280 720,190 C1020,80 1220,250 1540,170" fill="none" stroke="#3B9ECF" strokeWidth="1.2" />
            <path d="M-100,260 C240,180 440,340 740,270 C1040,160 1240,320 1540,250" fill="none" stroke="#3B9ECF" strokeWidth="1.5" />
            <path d="M-100,340 C260,260 460,400 760,350 C1060,240 1260,390 1540,330" fill="none" stroke="#3B9ECF" strokeWidth="1.2" />
            <path d="M-100,420 C280,340 480,460 780,430 C1080,320 1280,460 1540,410" fill="none" stroke="#3B9ECF" strokeWidth="1.5" />
            <path d="M-100,500 C300,420 500,520 800,510 C1100,400 1300,530 1540,490" fill="none" stroke="#3B9ECF" strokeWidth="1.2" />
          </svg>
        </div>

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-[#3B9ECF] block mb-2">
            — TENTANG KAMI —
          </span>
          <h2 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[#1B3A4B] mb-6">
            Kenapa Memilih Trip Banyuwangi?
          </h2>
          <p className="text-xs sm:text-sm md:text-base text-[#274454] leading-relaxed font-normal max-w-3xl mx-auto mb-10">
            PT TRIPTURE EXPERIENCE INDONESIA adalah perusahaan yang berjalan di bidang jasa perjalanan wisata dan penyedia dokumentasi perjalanan di dunia pariwisata. Kami hadir dengan percaya diri bahwa kami akan memberikan pelayanan yang berkesan, aman dan menyenangkan bagi seluruh pelanggan. Berdiri sejak 2025, kami telah memiliki banyak pengalaman untuk memberikan pelayanan yang sangat luar biasa dan tak terlupakan.
          </p>

          {/* Trust Highlights Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
            <div className="p-3.5 rounded-xl bg-white border border-[#E2EAF0] shadow-2xs flex items-center justify-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F3F8FA] text-[#3B9ECF] flex items-center justify-center font-bold text-xs shrink-0">
                ✓
              </div>
              <span className="text-xs font-bold text-[#1B3A4B]">Izin Usaha Resmi</span>
            </div>
            <div className="p-3.5 rounded-xl bg-white border border-[#E2EAF0] shadow-2xs flex items-center justify-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F3F8FA] text-[#3B9ECF] flex items-center justify-center font-bold text-xs shrink-0">
                ★
              </div>
              <span className="text-xs font-bold text-[#1B3A4B]">Pemandu Lokal Berlisensi</span>
            </div>
            <div className="p-3.5 rounded-xl bg-white border border-[#E2EAF0] shadow-2xs flex items-center justify-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F3F8FA] text-[#3B9ECF] flex items-center justify-center font-bold text-xs shrink-0">
                ♥
              </div>
              <span className="text-xs font-bold text-[#1B3A4B]">Jaminan Keamanan Tur</span>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 4. Section "OUR CORE VALUES" ─── */}
      <section className="py-20 sm:py-24 bg-white border-b border-[#E2EAF0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-[#3B9ECF] block mb-2">
            — OUR CORE VALUES —
          </span>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-[#1B3A4B] tracking-tight mb-14">
            Guiding Every Journey With Integrity and Passion
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            {CORE_VALUES.map((val, idx) => (
              <div
                key={idx}
                className="flex flex-col items-center text-center p-6 sm:p-7 rounded-2xl bg-white border border-[#E2EAF0] hover:border-[#3B9ECF] shadow-2xs hover:shadow-md transition-all duration-300"
              >
                <div className="w-13 h-13 rounded-full border border-[#E2EAF0] text-[#3B9ECF] bg-[#F3F8FA] flex items-center justify-center mb-4">
                  {val.icon}
                </div>
                <h3 className="text-base font-bold text-[#1B3A4B] mb-2">
                  {val.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#8299A5] leading-relaxed">
                  {val.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── 5. Section "Top Destinations Banyuwangi" ─── */}
      <section id="destinasi" className="py-20 sm:py-24 bg-[#F3F8FA] scroll-mt-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-3">
            <div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-[#1B3A4B] tracking-tight">
                Top Destinations Banyuwangi
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#8299A5] md:text-right max-w-md">
              Discover the most sought-after locations for your next adventure
            </p>
          </div>

          {/* 3 Vertical Destination Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-7">
            {TOP_DESTINATIONS.map((dest, idx) => (
              <Link
                key={idx}
                href={dest.href}
                className="group relative h-[400px] sm:h-[440px] rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 block border border-[#E2EAF0]"
              >
                <Image
                  src={dest.image}
                  alt={dest.name}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none" />
                <div className="absolute top-4 left-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-white/95 text-[#1B3A4B] shadow-2xs">
                    Banyuwangi
                  </span>
                </div>
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <h3 className="text-lg sm:text-xl font-bold uppercase tracking-wide leading-tight mb-1">
                    {dest.name}
                  </h3>
                  <p className="text-xs text-slate-200 line-clamp-2 leading-relaxed font-light">
                    {dest.desc}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ─── 6. Section "Paket Wisata Banyuwangi" ─── */}
      <section id="paket-wisata" className="py-20 sm:py-24 bg-white border-b border-[#E2EAF0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
            <div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-[#1B3A4B] tracking-tight">
                Paket Wisata Banyuwangi
              </h2>
            </div>
            <Link
              href="/destinasi"
              className="inline-flex items-center px-5 py-2.5 rounded-full bg-[#3B9ECF] hover:bg-[#2b84b2] text-white font-semibold text-xs sm:text-sm transition-all shadow-xs"
            >
              Discover Destinations
            </Link>
          </div>

          {/* Duration Category Banners Row (5 Items matching Reference Page 2) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4 mb-12">
            <Link
              href="/packages/one-day"
              className="group relative h-28 sm:h-32 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex items-end p-3"
            >
              <Image
                src="https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=400&q=80"
                alt="1 Day Trip"
                fill
                className="object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
              <span className="relative z-10 text-white font-bold text-xs sm:text-sm">
                1 Day
              </span>
            </Link>

            <Link
              href="/packages/2d1n"
              className="group relative h-28 sm:h-32 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex items-end p-3"
            >
              <Image
                src="https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=400&q=80"
                alt="2 Day 1 Night"
                fill
                className="object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
              <span className="relative z-10 text-white font-bold text-xs sm:text-sm">
                2 Day 1 Night
              </span>
            </Link>

            <Link
              href="/packages/3d2n"
              className="group relative h-28 sm:h-32 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex items-end p-3"
            >
              <Image
                src="https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=400&q=80"
                alt="3 Day 2 Night"
                fill
                className="object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
              <span className="relative z-10 text-white font-bold text-xs sm:text-sm">
                3 Day 2 Night
              </span>
            </Link>

            <Link
              href="/packages/open-trip"
              className="group relative h-28 sm:h-32 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex items-end p-3"
            >
              <Image
                src="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80"
                alt="Open Trip"
                fill
                className="object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
              <span className="relative z-10 text-white font-bold text-xs sm:text-sm">
                Open Trip
              </span>
            </Link>

            <Link
              href="/contact"
              className="group relative h-28 sm:h-32 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex items-end p-3 col-span-2 sm:col-span-1"
            >
              <Image
                src="https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=400&q=80"
                alt="Group Trip & Gathering"
                fill
                className="object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
              <span className="relative z-10 text-white font-bold text-xs sm:text-sm">
                Group Trip & Gathering
              </span>
            </Link>
          </div>

          {/* Real Database Featured Trip Cards Grid */}
          {trips.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
              {trips.map((trip) => (
                <TripCard key={trip.id} trip={trip} />
              ))}
            </div>
          ) : (
            <div className="p-8 sm:p-12 text-center bg-[#F3F8FA] rounded-2xl border border-[#E2EAF0]">
              <p className="text-sm font-semibold text-[#1B3A4B] mb-2">
                Belum ada paket wisata aktif yang dipublikasikan.
              </p>
              <p className="text-xs text-[#8299A5] mb-4">
                Silakan hubungi tim kami untuk konsultasi rencana liburan Anda.
              </p>
              <a
                href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"}?text=Halo%20Admin%20Tripture,%20apakah%20ada%20paket%20wisata%20tersedia?`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#3B9ECF] hover:bg-[#2b84b2] text-white text-xs font-bold shadow-xs transition"
              >
                <WhatsAppIcon className="w-4 h-4 text-white" />
                <span>Hubungi Admin via WhatsApp</span>
              </a>
            </div>
          )}
        </div>
      </section>

      {/* ─── 7. Section "TESTIMONIALS" ─── */}
      <section className="py-20 sm:py-24 bg-[#F3F8FA] border-b border-[#E2EAF0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-12 items-start">
            <div className="lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-[#3B9ECF] block mb-2">
                — TESTIMONIALS —
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-[#1B3A4B] tracking-tight leading-tight">
                Travel Memories Shared
              </h2>
            </div>
            <div className="lg:col-span-7 space-y-2">
              <h3 className="text-sm sm:text-base font-bold text-[#1B3A4B]">
                Lihat bagaimana TRIPTURE membuat perbedaan dalam perjalanan mereka..
              </h3>
              <p className="text-xs sm:text-sm text-[#8299A5] leading-relaxed">
                TRIPTURE hadir untuk menghadirkan pengalaman perjalanan yang tak terlupakan. Dengan layanan profesional, destinasi pilihan, dan panduan berpengalaman, kami memastikan setiap momen perjalanan Anda menjadi kenangan indah.
              </p>
            </div>
          </div>

          {/* Testimonial Cards (3 items matching Reference Page 2) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-7">
            {TESTIMONIALS.map((item, idx) => (
              <div
                key={idx}
                className="p-6 rounded-2xl bg-white border border-[#E2EAF0] hover:border-[#3B9ECF]/60 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  {/* 5 Amber Stars */}
                  <div className="flex items-center gap-1 text-amber-400 text-sm mb-4">
                    <span>★</span>
                    <span>★</span>
                    <span>★</span>
                    <span>★</span>
                    <span>★</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#274454] leading-relaxed font-light italic mb-6">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                </div>

                <div className="pt-4 border-t border-[#E2EAF0] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#3B9ECF] text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-xs">
                    {item.initial}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[#1B3A4B] leading-tight">
                      {item.name}
                    </h4>
                    <span className="text-[11px] text-[#8299A5]">
                      {item.year}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── 8. Section "Destinations & Kuliner" (Articles) ─── */}
      <section className="py-20 sm:py-24 bg-white border-b border-[#E2EAF0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section Hero Kicker & Title */}
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="text-xs font-bold uppercase tracking-widest text-[#3B9ECF] block mb-2">
              — EXPLORE BANYUWANGI —
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#1B3A4B] tracking-tight mb-3">
              Destinations & Kuliner
            </h2>
            <p className="text-xs sm:text-sm text-[#8299A5] leading-relaxed">
              Temukan destinasi wisata alam, budaya, dan kuliner terbaik di Banyuwangi. Panduan lengkap untuk perjalanan tak terlupakan.
            </p>
          </div>

          {/* Subheader: Artikel Terbaru */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-[#1B3A4B] tracking-tight">
                Artikel Terbaru
              </h3>
              <p className="text-xs sm:text-sm text-[#8299A5] mt-1">
                Destinasi, kuliner, tips perjalanan, dan budaya Banyuwangi.
              </p>
            </div>
            <Link
              href="/artikel"
              className="inline-flex items-center text-xs sm:text-sm font-semibold text-[#3B9ECF] hover:text-[#1B3A4B] transition"
            >
              <span>Lihat Semua Artikel</span>
            </Link>
          </div>

          {/* Category Filter Pills (matching Reference Page 5 & 6) */}
          <div className="flex items-center gap-2 mb-8 overflow-x-auto pb-2 scrollbar-none">
            {["Semua", "Destinasi", "Kuliner", "Tips", "Budaya"].map((cat, i) => (
              <Link
                key={i}
                href={cat === "Semua" ? "/artikel" : `/artikel?category=${encodeURIComponent(cat)}`}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  i === 0
                    ? "bg-[#1B3A4B] text-white"
                    : "bg-[#F3F8FA] text-[#274454] hover:bg-[#E2EAF0]"
                }`}
              >
                {cat}
              </Link>
            ))}
          </div>

          {/* Articles Grid */}
          {articles.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
              {articles.map((art) => (
                <article
                  key={art.id}
                  className="group flex flex-col bg-white rounded-2xl border border-[#E2EAF0] overflow-hidden shadow-2xs hover:shadow-lg hover:border-[#3B9ECF]/60 transition-all duration-300 hover:-translate-y-1"
                >
                  <Link
                    href={`/artikel/${encodeURIComponent(art.slug)}`}
                    className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 block"
                  >
                    <Image
                      src={art.coverImage || "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80"}
                      alt={art.coverImageAlt || art.title}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                    />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
                      <span className="inline-block text-[11px] font-bold text-[#1B3A4B] bg-white/90 backdrop-blur-xs px-2.5 py-0.5 rounded-md border border-[#E2EAF0] shadow-2xs">
                        {art.category}
                      </span>
                      {art.featured && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-100/90 backdrop-blur-xs px-2 py-0.5 rounded-md border border-amber-200/80 shadow-2xs">
                          <span>★</span>
                          <span>Pilihan</span>
                        </span>
                      )}
                    </div>
                  </Link>

                  <div className="p-5 flex flex-col flex-1">
                    <div className="flex items-center gap-2 text-[11px] text-[#8299A5] mb-2 font-medium">
                      <span>{art.date}</span>
                      <span>•</span>
                      <span>{art.readTime}</span>
                    </div>

                    <h3 className="text-base font-bold text-[#1B3A4B] group-hover:text-[#3B9ECF] transition-colors line-clamp-2 leading-snug mb-2">
                      <Link href={`/artikel/${encodeURIComponent(art.slug)}`}>
                        {art.title}
                      </Link>
                    </h3>

                    <p className="text-xs text-[#8299A5] line-clamp-2 leading-relaxed mb-4 flex-1">
                      {art.excerpt}
                    </p>

                    <div className="pt-3 border-t border-[#E2EAF0] flex items-center justify-between text-xs">
                      <span className="text-[#8299A5] font-medium truncate max-w-[140px]">
                        {art.authorName}
                      </span>
                      <Link
                        href={`/artikel/${encodeURIComponent(art.slug)}`}
                        className="font-bold text-[#3B9ECF] hover:text-[#1B3A4B] inline-flex items-center"
                      >
                        <span>Baca Selengkapnya</span>
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center bg-[#F3F8FA] rounded-2xl border border-[#E2EAF0]">
              <p className="text-xs sm:text-sm text-[#8299A5]">
                Belum ada artikel yang dipublikasikan saat ini.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ─── 9. Section "Call to Action" ("Lets Start your Journeys in Banyuwangi") ─── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 w-full">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#1B3A4B] via-[#204052] to-[#274454] p-8 sm:p-14 text-center text-white shadow-xl shadow-[#1B3A4B]/20 border border-[#274454]">
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight mb-3">
            Lets Start your Journeys in Banyuwangi
          </h2>
          <p className="text-xs sm:text-sm md:text-base text-[#E2EAF0] max-w-xl mx-auto leading-relaxed mb-8 font-light">
            Hubungi kami sekarang untuk mendapatkan penawaran terbaik. Kami siap membantu merencanakan perjalanan wisata impian Anda di Banyuwangi
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5">
            <a
              href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"}?text=Halo%20Tripture,%20saya%20ingin%20merencanakan%20perjalanan`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#3B9ECF] hover:bg-[#2b84b2] text-white font-bold text-xs sm:text-sm shadow-md transition-all hover:scale-102 active:scale-98"
            >
              <WhatsAppIcon className="w-4 h-4 text-white" />
              <span>WhatsApp</span>
            </a>
            <Link
              href="/packages"
              className="inline-flex items-center px-6 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white border border-[#E2EAF0]/40 font-semibold text-xs sm:text-sm transition-all hover:scale-102 active:scale-98"
            >
              View Packages
            </Link>
          </div>
        </div>
      </section>

      {/* ─── 10. Footer ─── */}
      <Footer />
    </div>
  );
}
