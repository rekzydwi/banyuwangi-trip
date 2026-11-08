import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { TripCard, type TripCardData } from "@/components/TripCard";
import { getPublishedArticles, type TransformedArticle } from "@/lib/article-db";

export const instant = false;

export const metadata: Metadata = {
  title: "Trip Banyuwangi — Jelajahi Kawah Ijen, Baluran & Menjangan",
  description:
    "Rasakan petualangan terbaik di Banyuwangi bersama Trip Banyuwangi. Jelajahi keindahan alam, budaya, dan kuliner khas Banyuwangi dengan panduan terpercaya.",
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

// ─── 6 Core Values Data ───────────────────────────────────────────────────────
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
    desc: "Kami menampilkan keindahan dan kekayaan alam Banyuwangi secara autentik, jujur, dan berakar pada kearifan lokal.",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
      </svg>
    ),
  },
  {
    title: "Sustainability",
    desc: "Kami mendukung pariwisata yang berkelanjutan, ramah lingkungan, dan bertanggung jawab terhadap kelestarian alam.",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582" />
      </svg>
    ),
  },
  {
    title: "Innovation",
    desc: "Kami terus berinovasi dalam mengemas rencana perjalanan yang efisien, aman, dan mengikuti kebutuhan wisatawan masa kini.",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 0 0 1.5-.189m-1.5.189a6.01 6.01 0 0 1-1.5-.189m3.75 7.478a12.06 12.06 0 0 1-4.5 0m3.75 2.383a14.406 14.406 0 0 1-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 1 0-7.516 0c.85.493 1.508 1.333 1.508 2.316V18" />
      </svg>
    ),
  },
  {
    title: "Transparency",
    desc: "Memberikan kepastian informasi rute, jadwal, dan transparansi biaya tanpa ada biaya tersembunyi demi ketenangan Anda.",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
      </svg>
    ),
  },
  {
    title: "Excellence",
    desc: "Berkomitmen menghadirkan standar pelayanan tertinggi melalui pemandu lokal terverifikasi dan armada yang selalu prima.",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 18.75h-9m9 0a3 3 0 0 1 3 3h-15a3 3 0 0 1 3-3m9 0v-3.375c0-.621-.504-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.004-6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3 0a6 6 0 1 0-12 0 6 6 0 0 0 12 0Z" />
      </svg>
    ),
  },
];

// ─── 6 Top Destinations Data ──────────────────────────────────────────────────
const TOP_DESTINATIONS = [
  {
    name: "KAWAH IJEN",
    desc: "Kawah Ijen Banyuwangi: Pesona Blue Fire dan Danau Kawah yang Mendunia",
    image: "https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=800&q=80",
    href: "/packages",
  },
  {
    name: "PULAU TABUHAN",
    desc: "Temukan Pesona Laut Biru dan Keindahan Bawah Laut di Pulau Tabuhan",
    image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80",
    href: "/packages",
  },
  {
    name: "PULAU MENJANGAN",
    desc: "Jelajahi Laut Jernih dan Pesona Bawah Laut yang Menakjubkan di Pulau Menjangan",
    image: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=800&q=80",
    href: "/packages",
  },
  {
    name: "TAMAN NASIONAL BALURAN",
    desc: "Padang Savana Bekol dan Satwa Liar Eksotis Africa van Java di Banyuwangi",
    image: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80",
    href: "/packages",
  },
  {
    name: "PULAU MERAH",
    desc: "Matahari Terbenam Memukau dan Panorama Bukit Karang Ikonik Pantai Pulau Merah",
    image: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80",
    href: "/packages",
  },
  {
    name: "GREEN ISLAND (TELUK HIJAU)",
    desc: "Keindahan Alami Pasir Putih Bersih dan Air Laut Hijau Toska Sebening Kristal",
    image: "https://images.unsplash.com/photo-1518509562904-e7ef99cdcc86?auto=format&fit=crop&w=800&q=80",
    href: "/packages",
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

      {/* ─── 2. Hero Section (Full Screen & Left-Aligned Title) ─── */}
      <section className="relative min-h-screen flex items-center overflow-hidden bg-[#0a1e38]">
        {/* Bright Sunny Aerial Tropical Island Sea Landscape (matching Reference Page 1) */}
        <Image
          src="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=2400&q=85"
          alt="Panorama Pulau dan Laut Banyuwangi"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-85"
        />

        {/* Soft Vignette Overlay for Crisp Contrast (Natural smooth gradients) */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/35 to-transparent pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a1e38]/70 via-transparent to-transparent pointer-events-none" />

        {/* Hero Content (Strictly Left-Aligned, 2-line title, elegant light font) */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full pt-28 pb-16 sm:py-32">
          <div className="max-w-2xl text-left">
            <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-[76px] font-light text-white tracking-tight leading-[1.08] mb-6 drop-shadow-sm lowercase">
              fine more<br />experience
            </h1>

            <p className="text-sm sm:text-base text-white/90 leading-relaxed mb-8 font-light drop-shadow-xs max-w-xl">
              Rasakan petualangan terbaik di Banyuwangi bersama Trip Banyuwangi. Jelajahi keindahan alam, budaya, dan kuliner khas Banyuwangi dengan panduan terpercaya.
            </p>

            {/* Action Button: ONLY View Packages outline transparent (WhatsApp removed per user instruction) */}
            <div className="flex items-center gap-4">
              <Link
                href="/packages"
                className="inline-flex items-center justify-center px-7 py-3 rounded-full border border-white/70 hover:border-white hover:bg-white/15 text-white font-medium text-xs sm:text-sm backdrop-blur-xs transition-all duration-200 shadow-sm hover:scale-102 active:scale-98"
              >
                View Packages
              </Link>
            </div>
          </div>
        </div>

        {/* Trusted Badge at Bottom Right (Matching Reference Image 2: Solid White Pill) */}
        <div className="absolute bottom-8 right-6 sm:right-12 z-20">
          <div className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-white text-slate-800 text-xs sm:text-sm font-medium shadow-xl shadow-black/20 hover:scale-102 transition-transform">
            <span className="w-2 h-2 rounded-sm bg-[#2ca5cb] rotate-45 shrink-0" />
            <span>
              Trusted by <strong className="font-bold text-slate-900">10,000+ Travelers</strong>
            </span>
          </div>
        </div>
      </section>

      {/* ─── 3. Section "Kenapa Harus Trip Banyuwangi?" with Topographic Waves (Reference Page 1) ─── */}
      <section className="relative py-20 sm:py-28 bg-[#18558c] text-white overflow-hidden">
        {/* Topographic Contour Elevation Overlay (Reference Page 1) */}
        <div className="absolute inset-0 opacity-25 pointer-events-none">
          <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" viewBox="0 0 1440 600">
            <path d="M-100,100 C200,20 400,220 700,110 C1000,0 1200,180 1540,90" fill="none" stroke="#ffffff" strokeWidth="1.5" />
            <path d="M-100,180 C220,100 420,280 720,190 C1020,80 1220,250 1540,170" fill="none" stroke="#ffffff" strokeWidth="1.2" />
            <path d="M-100,260 C240,180 440,340 740,270 C1040,160 1240,320 1540,250" fill="none" stroke="#ffffff" strokeWidth="1.5" />
            <path d="M-100,340 C260,260 460,400 760,350 C1060,240 1260,390 1540,330" fill="none" stroke="#ffffff" strokeWidth="1.2" />
            <path d="M-100,420 C280,340 480,460 780,430 C1080,320 1280,460 1540,410" fill="none" stroke="#ffffff" strokeWidth="1.5" />
            <path d="M-100,500 C300,420 500,520 800,510 C1100,400 1300,530 1540,490" fill="none" stroke="#ffffff" strokeWidth="1.2" />
          </svg>
        </div>

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white mb-6">
            Kenapa Harus Trip Banyuwangi?
          </h2>
          <p className="text-xs sm:text-sm md:text-base text-white/90 leading-relaxed font-normal max-w-3xl mx-auto">
            TRIP BANYUWANGI adalah penyedia jasa perjalanan wisata dan penyedia dokumentasi perjalanan di dunia pariwisata. Kami hadir dengan percaya diri bahwa kami akan memberikan pelayanan yang berkesan, aman dan menyenangkan bagi seluruh pelanggan. Berdiri dengan komitmen tinggi, kami telah memiliki banyak pengalaman untuk memberikan pelayanan yang sangat luar biasa dan tak terlupakan.
          </p>
        </div>
      </section>

      {/* ─── 4. Section "OUR CORE VALUES" (6 Balanced Value Cards) ─── */}
      <section className="py-20 sm:py-24 bg-white border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600 block mb-2">
            — OUR CORE VALUES —
          </span>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-14">
            Guiding Every Journey With Integrity and Passion
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {CORE_VALUES.map((val, idx) => (
              <div
                key={idx}
                className="flex flex-col items-center text-center p-6 sm:p-7 rounded-2xl bg-white border border-slate-100 hover:border-sky-300 shadow-2xs hover:shadow-md transition-all duration-300"
              >
                <div className="w-13 h-13 rounded-full border border-sky-300 text-sky-500 bg-sky-50/50 flex items-center justify-center mb-4">
                  {val.icon}
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-2">
                  {val.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  {val.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── 5. Section "Top Destinations Banyuwangi" (6 Destinasi — id="destinations") ─── */}
      <section id="destinations" className="py-20 sm:py-24 bg-slate-50 scroll-mt-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-3">
            <div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Top Destinations Banyuwangi
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 max-w-sm md:text-right leading-relaxed">
              Discover the most sought-after locations for your next adventure
            </p>
          </div>

          {/* 6 Vertical Destination Cards Grid (3 Columns x 2 Rows) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
            {TOP_DESTINATIONS.map((dest, idx) => (
              <Link
                key={idx}
                href={dest.href}
                className="group relative h-[380px] sm:h-[420px] rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 block"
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
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-white/90 text-slate-800 shadow-2xs">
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

      {/* ─── 6. Section "Paket Wisata Banyuwangi" (Reference Page 2) ─── */}
      <section id="paket-wisata" className="py-20 sm:py-24 bg-white border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
            <div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Paket Wisata Banyuwangi
              </h2>
            </div>
            <Link
              href="/#destinations"
              className="inline-flex items-center px-5 py-2 rounded-full bg-[#2ca5cb] hover:bg-[#2593b5] text-white font-bold text-xs sm:text-sm transition-all shadow-xs"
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
            <div className="p-8 sm:p-12 text-center bg-slate-50 rounded-2xl border border-slate-200/80">
              <p className="text-sm font-semibold text-slate-700 mb-2">
                Belum ada paket wisata aktif yang dipublikasikan.
              </p>
              <p className="text-xs text-slate-500 mb-4">
                Silakan hubungi tim kami untuk konsultasi rencana liburan Anda.
              </p>
              <a
                href="https://wa.me/6281234567890?text=Halo%20Trip%20Banyuwangi,%20apakah%20ada%20paket%20wisata%20tersedia?"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#2ca5cb] hover:bg-[#2593b5] text-white text-xs font-bold shadow-xs transition"
              >
                <WhatsAppIcon className="w-4 h-4 text-white" />
                <span>Hubungi Admin via WhatsApp</span>
              </a>
            </div>
          )}
        </div>
      </section>

      {/* ─── 7. Section "TESTIMONIALS" / Travel Memories Shared (Reference Page 2) ─── */}
      <section className="py-20 sm:py-24 bg-slate-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-12 items-start">
            <div className="lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-sky-600 block mb-2">
                — TESTIMONIALS
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                Travel Memories Shared
              </h2>
            </div>
            <div className="lg:col-span-7 space-y-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Lihat bagaimana TRIP BANYUWANGI membuat perbedaan dalam perjalanan mereka..
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                TRIP BANYUWANGI hadir untuk menghadirkan pengalaman perjalanan yang tak terlupakan. Dengan layanan profesional, destinasi pilihan, dan panduan berpengalaman, kami memastikan setiap momen perjalanan Anda menjadi kenangan indah.
              </p>
            </div>
          </div>

          {/* Testimonial Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-7">
            {/* Card 1 */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex text-amber-400 text-sm mb-3">
                  ★★★★★
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed mb-6 font-normal">
                  &ldquo;Pelayanan top, guide sangat informatif. Recommended banget!&rdquo;
                </p>
              </div>
              <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                <div className="w-9 h-9 rounded-full bg-sky-500 text-white font-bold flex items-center justify-center text-xs">
                  B
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 leading-tight">Budi</h4>
                  <p className="text-[10px] text-slate-400">2025</p>
                </div>
              </div>
            </div>

            {/* Card 2 */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex text-amber-400 text-sm mb-3">
                  ★★★★★
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed mb-6 font-normal">
                  &ldquo;Terimakasih Trip Banyuwangi Keren Banget, best trip di banyuwangi selama 3 hari ini.&rdquo;
                </p>
              </div>
              <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                <div className="w-9 h-9 rounded-full bg-sky-500 text-white font-bold flex items-center justify-center text-xs">
                  L
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 leading-tight">Lia</h4>
                  <p className="text-[10px] text-slate-400">2025</p>
                </div>
              </div>
            </div>

            {/* Card 3 */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex text-amber-400 text-sm mb-3">
                  ★★★★★
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed mb-6 font-normal">
                  &ldquo;Best Trip! Servicenya Trip Banyuwangi Dokumentasinya suka banget.&rdquo;
                </p>
              </div>
              <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                <div className="w-9 h-9 rounded-full bg-sky-500 text-white font-bold flex items-center justify-center text-xs">
                  L
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 leading-tight">Lita</h4>
                  <p className="text-[10px] text-slate-400">2025</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 7b. Section "Artikel & Tips Wisata Banyuwangi" (Tahap 4C) ─── */}
      {articles.length > 0 && (
        <section className="py-20 sm:py-24 bg-white border-b border-slate-100">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-sky-600 block mb-2">
                  — PANDUAN PERJALANAN —
                </span>
                <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                  Artikel & Tips Wisata Banyuwangi
                </h2>
              </div>
              <Link
                href="/artikel"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-sky-600 hover:text-sky-700 transition group"
              >
                <span>Lihat Semua Panduan</span>
                <span className="group-hover:translate-x-1 transition-transform">→</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
              {articles.map((art) => (
                <article
                  key={art.id}
                  className="group flex flex-col bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs hover:shadow-lg transition-all duration-300 hover:-translate-y-1"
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
                      <span className="inline-block text-[11px] font-bold text-sky-800 bg-sky-100/90 backdrop-blur-xs px-2.5 py-0.5 rounded-md border border-sky-200/80 shadow-2xs">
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
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-2 font-medium">
                      <span>{art.date}</span>
                      <span>•</span>
                      <span>{art.readTime}</span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 group-hover:text-sky-600 transition-colors line-clamp-2 leading-snug mb-2">
                      <Link href={`/artikel/${encodeURIComponent(art.slug)}`}>
                        {art.title}
                      </Link>
                    </h3>

                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4 flex-1">
                      {art.excerpt}
                    </p>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-medium truncate max-w-[140px]">
                        {art.authorName}
                      </span>
                      <Link
                        href={`/artikel/${encodeURIComponent(art.slug)}`}
                        className="font-bold text-sky-600 hover:text-sky-700 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform"
                      >
                        <span>Baca Selengkapnya</span>
                        <span>→</span>
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ─── 8. Section "Call to Action" (Reference Page 4) ─── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 w-full">
        <div className="relative rounded-3xl overflow-hidden bg-[#0c1f38] p-8 sm:p-14 text-center text-white shadow-xl shadow-sky-950/20 border border-white/10">
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight mb-3">
            Lets Start your Journeys in Banyuwangi
          </h2>
          <p className="text-xs sm:text-sm md:text-base text-slate-300 max-w-xl mx-auto leading-relaxed mb-8">
            Hubungi kami sekarang untuk mendapatkan penawaran terbaik. Kami siap membantu merencanakan perjalanan wisata impian Anda di Banyuwangi
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5">
            <a
              href="https://wa.me/6281234567890?text=Halo%20Trip%20Banyuwangi,%20saya%20ingin%20merencanakan%20perjalanan"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#2ca5cb] hover:bg-[#2593b5] text-white font-bold text-xs sm:text-sm shadow-md transition-all hover:scale-102"
            >
              <WhatsAppIcon className="w-4 h-4 text-white" />
              <span>WhatsApp</span>
            </a>
            <Link
              href="/packages"
              className="inline-flex items-center px-6 py-2.5 rounded-full bg-transparent hover:bg-white/10 text-white border border-white/40 font-semibold text-xs sm:text-sm transition-all hover:scale-102"
            >
              View Packages
            </Link>
          </div>
        </div>
      </section>

      {/* ─── 9. Footer ─── */}
      <Footer />
    </div>
  );
}
