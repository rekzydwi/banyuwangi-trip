import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  getPublishedTripBySlug,
  getPublishedTripMetadata,
} from "@/lib/trip-service";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { TripGallery } from "@/components/trip-detail/TripGallery";
import { TripItinerary } from "@/components/trip-detail/TripItinerary";
import { TripBookingWidget } from "@/components/trip-detail/TripBookingWidget";
import { formatIDR } from "@/lib/currency";
import { getPublishedArticles, type TransformedArticle } from "@/lib/article-db";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const trip = await getPublishedTripMetadata(slug);

  if (!trip) {
    return {
      title: "Paket Wisata Tidak Ditemukan",
      description: "Paket wisata yang Anda tuju tidak ditemukan atau belum dipublikasikan.",
    };
  }

  const metaTitle = trip.seoTitle || trip.title;
  const metaDesc =
    trip.seoDescription ||
    trip.tagline ||
    trip.description.slice(0, 155).replace(/\n/g, " ");

  return {
    title: metaTitle,
    description: metaDesc,
    openGraph: {
      title: metaTitle,
      description: metaDesc,
      images: [
        {
          url: trip.coverImage,
          width: 1200,
          height: 630,
          alt: trip.title,
        },
      ],
    },
  };
}

export default async function TripDetailPage({ params }: PageProps) {
  await connection();
  const { slug } = await params;
  const trip = await getPublishedTripBySlug(slug, { incrementView: true });

  // 1. Not Found / Unpublished State
  if (!trip) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
        <Navbar />
        <main className="flex-1 container-wide py-16 sm:py-24 flex items-center justify-center">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200/90 p-8 sm:p-10 text-center shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 mx-auto flex items-center justify-center mb-4">
              <svg
                className="w-8 h-8"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
                />
              </svg>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mb-2">
              Paket Wisata Tidak Ditemukan
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed mb-6">
              Paket trip ini mungkin sudah tidak aktif, sedang diperbarui jadwalnya oleh pengelola, atau URL yang Anda masukkan kurang tepat.
            </p>
            <Link
              href="/#paket-wisata"
              className="btn-primary text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl inline-flex items-center gap-2 shadow-sm"
            >
              <span>← Kembali ke Katalog Paket</span>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const mapUrl =
    trip.meetingPointLat && trip.meetingPointLng
      ? `https://www.google.com/maps/search/?api=1&query=${trip.meetingPointLat},${trip.meetingPointLng}`
      : null;

  // Rekomendasi Artikel Terkait Berdasarkan Kategori / Destinasi Trip
  let relatedArticles: TransformedArticle[] = [];
  try {
    const queryTerm = trip.category || trip.title.split(" ")[0] || "Banyuwangi";
    const articlesRes = await getPublishedArticles({
      search: queryTerm,
      perPage: 3,
    });
    relatedArticles = articlesRes.articles.slice(0, 3);
    // Jika tidak ada artikel spesifik kategori, fallback ambil artikel published terbaru
    if (relatedArticles.length === 0) {
      const fallbackRes = await getPublishedArticles({ perPage: 3 });
      relatedArticles = fallbackRes.articles.slice(0, 3);
    }
  } catch (err) {
    console.error("Gagal memuat artikel terkait trip:", err);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <Navbar />

      {/* Breadcrumbs & Navigation Bar */}
      <section className="bg-white border-b border-slate-200/80 py-3 sm:py-4">
        <div className="container-wide flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 flex-wrap">
            <Link
              href="/"
              className="hover:text-primary-600 transition-colors font-medium"
            >
              Beranda
            </Link>
            <span>/</span>
            <Link
              href="/#paket-wisata"
              className="hover:text-primary-600 transition-colors font-medium"
            >
              Paket Wisata
            </Link>
            <span>/</span>
            <span className="text-slate-400">{trip.category}</span>
            <span>/</span>
            <span className="text-slate-900 font-semibold truncate max-w-[200px] sm:max-w-[320px]">
              {trip.title}
            </span>
          </nav>

          <Link
            href="/#paket-wisata"
            className="inline-flex items-center gap-1.5 font-bold text-primary-600 hover:text-primary-700 transition-colors ml-auto sm:ml-0"
          >
            <span>← Kembali ke Katalog</span>
          </Link>
        </div>
      </section>

      {/* Main Content Layout */}
      <main className="flex-1 container-wide py-6 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* ══════════════════════════════════════════════════════════
              LEFT COLUMN (COL 1 to 7/8): Content, Gallery, Details
          ══════════════════════════════════════════════════════════ */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-8 sm:space-y-10">
            {/* 1. Gallery Section */}
            <TripGallery
              coverImage={trip.coverImage}
              title={trip.title}
              category={trip.category}
              durationLabel={trip.durationLabel}
              rating={trip.rating}
              reviewCount={trip.reviewCount}
              images={trip.images}
            />

            {/* 2. Header & Title Info */}
            <div className="space-y-3">
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                {trip.title}
              </h1>

              {trip.tagline && (
                <p className="text-sm sm:text-base text-slate-600 font-medium leading-relaxed">
                  {trip.tagline}
                </p>
              )}

              {/* Location & Meeting Point Card */}
              <div className="mt-4 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0 mt-0.5">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
                      />
                    </svg>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide block">
                      Titik Kumpul (Meeting Point)
                    </span>
                    <h3 className="font-bold text-slate-900 text-sm">
                      {trip.meetingPointName}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {trip.meetingPointAddress}
                    </p>
                  </div>
                </div>

                {mapUrl && (
                  <a
                    href={mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary text-xs font-semibold py-2 px-3.5 rounded-xl shrink-0 inline-flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <span>Buka Peta</span>
                    <span>↗</span>
                  </a>
                )}
              </div>
            </div>

            {/* 3. Highlights Section */}
            {trip.highlights && trip.highlights.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-accent-500" />
                  Sorotan Petualangan (Highlights)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {trip.highlights.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/60 text-xs sm:text-sm text-slate-700 font-medium"
                    >
                      <span className="w-5 h-5 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5">
                        ✓
                      </span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Deskripsi Lengkap Paket */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-3">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-primary-500" />
                Deskripsi Paket Wisata
              </h2>
              <div className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line space-y-3">
                {trip.description}
              </div>
            </div>

            {/* 5. Variasi Paket & Fasilitas per Varian */}
            {trip.packageTiers && trip.packageTiers.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-primary-500" />
                    Pilihan Paket & Fasilitas Varian
                  </h2>
                  <span className="text-xs font-semibold text-slate-400">
                    {trip.packageTiers.length} Opsi
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {trip.packageTiers.map((tier) => (
                    <div
                      key={tier.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                            {tier.name}
                          </h3>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-primary-100 text-primary-800">
                            {tier.pricingType === "PER_GROUP" ? "Per Grup" : "Per Orang"}
                          </span>
                        </div>

                        {tier.description && (
                          <p className="text-xs text-slate-500 leading-relaxed mb-3">
                            {tier.description}
                          </p>
                        )}

                        {/* Fasilitas spesifik varian */}
                        {tier.facilities && tier.facilities.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-slate-200/80">
                            <span className="text-[11px] font-bold text-slate-700 block">
                              Fasilitas Spesifik:
                            </span>
                            <ul className="space-y-1 text-xs text-slate-600">
                              {tier.facilities.map((fac, idx) => (
                                <li key={idx} className="flex items-center gap-1.5">
                                  <span className="text-primary-600 font-bold">✓</span>
                                  <span>{fac}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex items-baseline justify-between">
                        <span className="text-xs text-slate-500 font-medium">
                          {tier.minParticipants > 1
                            ? `Min. ${tier.minParticipants} peserta`
                            : "Siap dipesan"}
                        </span>
                        <span className="text-base font-extrabold text-primary-700">
                          {formatIDR(tier.basePrice)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 6. Itinerary (Rencana Perjalanan) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-primary-500" />
                  Rencana Perjalanan (Itinerary)
                </h2>
                <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                  Durasi: {trip.durationLabel}
                </span>
              </div>

              <TripItinerary
                itineraries={trip.itineraries}
                durationLabel={trip.durationLabel}
              />
            </div>

            {/* 7. Fasilitas Termasuk & Tidak Termasuk (Includes & Excludes) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Includes */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-3">
                <div className="flex items-center gap-2 text-emerald-700">
                  <span className="w-7 h-7 rounded-lg bg-emerald-50 flex items-center justify-center font-bold text-sm">
                    ✓
                  </span>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    Fasilitas Termasuk
                  </h3>
                </div>
                {trip.includes && trip.includes.length > 0 ? (
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-700">
                    {trip.includes.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-emerald-600 font-bold mt-0.5">✓</span>
                        <span className="leading-snug">{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    Rincian fasilitas termasuk dapat dikonfirmasi dengan admin.
                  </p>
                )}
              </div>

              {/* Excludes */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-3">
                <div className="flex items-center gap-2 text-rose-700">
                  <span className="w-7 h-7 rounded-lg bg-rose-50 flex items-center justify-center font-bold text-sm">
                    ✕
                  </span>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    Tidak Termasuk
                  </h3>
                </div>
                {trip.excludes && trip.excludes.length > 0 ? (
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-700">
                    {trip.excludes.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-rose-500 font-bold mt-0.5">✕</span>
                        <span className="leading-snug">{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    Pengeluaran pribadi di luar fasilitas yang tercantum.
                  </p>
                )}
              </div>
            </div>

            {/* 8. Syarat, Ketentuan & Kebijakan Pembatalan */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                Ketentuan & Kebijakan Pembatalan
              </h2>

              <div className="space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                <div>
                  <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wide mb-1">
                    Kebijakan Pembatalan & Pengembalian Dana:
                  </h4>
                  <p className="p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 text-amber-900 text-xs">
                    {trip.cancellationPolicy ||
                      "Pembatalan sebelum batas H-10 berhak atas pengembalian dana 100%, dan pada H-10 sebesar 50% dari biaya yang memenuhi syarat (DP non-refundable)."}
                  </p>
                </div>

                {trip.termsAndConditions && (
                  <div>
                    <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wide mb-1">
                      Syarat & Ketentuan Perjalanan:
                    </h4>
                    <p className="whitespace-pre-line text-slate-600 text-xs">
                      {trip.termsAndConditions}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════
              RIGHT COLUMN (COL 8 to 12): Booking & Reservation Widget
          ══════════════════════════════════════════════════════════ */}
          <div className="lg:col-span-5 xl:col-span-4 w-full">
            <TripBookingWidget
              tripTitle={trip.title}
              tripSlug={trip.slug}
              meetingPointName={trip.meetingPointName}
              schedules={trip.schedules}
              packageTiers={trip.packageTiers}
            />
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════
            SECTION: PANDUAN & ARTIKEL WISATA TERKAIT
        ══════════════════════════════════════════════════════════ */}
        {relatedArticles.length > 0 && (
          <section className="mt-12 sm:mt-16 pt-10 sm:pt-12 border-t border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                  Panduan Perjalanan
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-2">
                  Artikel & Tips Wisata Terkait
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">
                  Pelajari panduan rute, persiapan fisik, dan rekomendasi aktivitas terbaik sebelum memulai perjalanan Anda.
                </p>
              </div>
              <Link
                href="/artikel"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-700 hover:text-emerald-800 shrink-0 transition"
              >
                <span>Lihat Semua Artikel</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {relatedArticles.map((art) => (
                <Link
                  key={art.id}
                  href={`/artikel/${art.slug}`}
                  className="group flex flex-col bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs hover:shadow-md hover:border-emerald-300 transition duration-200"
                >
                  <div className="relative aspect-16/10 overflow-hidden bg-slate-100">
                    <img
                      src={art.coverImage || "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80"}
                      alt={art.coverImageAlt || art.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      loading="lazy"
                    />
                    <div className="absolute top-3 left-3">
                      <span className="px-2.5 py-1 rounded-lg bg-white/90 backdrop-blur-xs text-[11px] font-bold text-slate-800 shadow-2xs">
                        {art.category}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 font-medium">
                        <span>{art.date}</span>
                        <span>•</span>
                        <span>{art.readTime}</span>
                      </div>
                      <h3 className="font-extrabold text-sm sm:text-base text-slate-900 group-hover:text-emerald-700 transition line-clamp-2 leading-snug">
                        {art.title}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                        {art.excerpt}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-700 group-hover:text-emerald-800">
                      <span>Baca Panduan</span>
                      <span className="transform group-hover:translate-x-1 transition duration-150">→</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
