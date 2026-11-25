import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import {
  getFeaturedArticleFromDb,
  getPublishedArticles,
  getPublishedCategories,
} from "@/lib/article-db";
import { ArticleListClient } from "@/components/articles/ArticleListClient";

export const metadata: Metadata = {
  title: "Artikel & Panduan Wisata Banyuwangi",
  description:
    "Temukan panduan lengkap wisata alam Kawah Ijen, Baluran, Pulau Menjangan, kuliner khas, dan tips perjalanan terlengkap di Banyuwangi.",
  alternates: {
    canonical: "/artikel",
  },
};

const FALLBACK_HERO_IMAGE =
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80";

export default async function ArticlesPage() {
  await connection();

  // Ambil data langsung dari service database (Prisma) di sisi server
  const [featuredArticle, categories, initialResult] = await Promise.all([
    getFeaturedArticleFromDb(),
    getPublishedCategories(),
    getPublishedArticles({ page: 1, perPage: 9 }),
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F8FA] text-[#1B3A4B]">
      <Navbar />

      {/* ─── 1. HERO SECTION: ARTIKEL UNGGULAN ─── */}
      <section className="bg-gradient-to-b from-[#F3F8FA] via-white to-[#F3F8FA] text-[#1B3A4B] border-b border-[#E2EAF0] relative overflow-hidden">
        {/* Subtle ambient texture */}
        <div className="absolute inset-0 bg-[radial-gradient(#3B9ECF_1px,transparent_1px)] [background-size:24px_24px] opacity-10 pointer-events-none" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 md:py-20 relative z-10">
          {featuredArticle ? (
            /* Layout Hero: Ada Artikel Unggulan / Terbaru */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Kolom Teks (7 cols) */}
              <div className="lg:col-span-7 space-y-4 sm:space-y-5 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#3B9ECF] bg-white border border-[#E2EAF0] px-3 py-1 rounded-full shadow-2xs">
                    {featuredArticle.featured ? "★ ARTIKEL UNGGULAN" : "— ARTIKEL TERBARU —"}
                  </span>
                  <span className="text-xs text-[#8299A5]">•</span>
                  <span className="text-xs font-semibold text-[#274454]">
                    {featuredArticle.category}
                  </span>
                  <span className="text-xs text-[#8299A5]">•</span>
                  <span className="text-xs text-[#8299A5]">
                    {featuredArticle.readTime}
                  </span>
                </div>

                <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight text-[#1B3A4B]">
                  <Link
                    href={`/artikel/${featuredArticle.slug}`}
                    className="hover:text-[#3B9ECF] transition-colors"
                  >
                    {featuredArticle.title}
                  </Link>
                </h1>

                <p className="text-xs sm:text-sm md:text-base text-[#8299A5] leading-relaxed line-clamp-3 font-normal">
                  {featuredArticle.excerpt}
                </p>

                {/* Author & CTA */}
                <div className="pt-2 flex flex-wrap items-center gap-4 sm:gap-6">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-[#3B9ECF] text-white font-bold flex items-center justify-center text-xs shadow-xs">
                      {featuredArticle.authorName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#1B3A4B]">
                        {featuredArticle.authorName}
                      </p>
                      <p className="text-[11px] text-[#8299A5]">
                        {featuredArticle.date}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/artikel/${featuredArticle.slug}`}
                    className="inline-flex items-center px-6 py-2.5 rounded-full bg-[#3B9ECF] hover:bg-[#2b84b2] text-white font-semibold text-xs sm:text-sm shadow-xs hover:shadow-md transition-all active:scale-98"
                  >
                    <span>Baca Artikel</span>
                  </Link>
                </div>
              </div>

              {/* Kolom Gambar (5 cols) */}
              <div className="lg:col-span-5">
                <Link
                  href={`/artikel/${featuredArticle.slug}`}
                  className="group block relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-[#E2EAF0] shadow-xl bg-white"
                >
                  <Image
                    src={featuredArticle.coverImage || FALLBACK_HERO_IMAGE}
                    alt={featuredArticle.coverImageAlt || featuredArticle.title}
                    fill
                    sizes="(max-width: 1024px) 100vw, 40vw"
                    priority
                    className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1B3A4B]/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                </Link>
              </div>
            </div>
          ) : (
            /* Layout Hero: Belum Ada Artikel Published */
            <div className="max-w-3xl mx-auto text-center space-y-4">
              <span className="text-xs font-bold uppercase tracking-widest text-[#3B9ECF] block">
                — EXPLORE BANYUWANGI —
              </span>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#1B3A4B]">
                Destinasi & Panduan Wisata
              </h1>
              <p className="text-xs sm:text-sm md:text-base text-[#8299A5] max-w-2xl mx-auto leading-relaxed">
                Temukan destinasi wisata alam, budaya, dan kuliner terbaik di Banyuwangi. Panduan lengkap untuk perjalanan tak terlupakan.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ─── 2. MAIN CONTENT: DAFTAR ARTIKEL DENGAN FILTER & SEARCH ─── */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 w-full flex-1">
        <div className="text-center max-w-xl mx-auto mb-8 sm:mb-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1B3A4B] tracking-tight mb-2">
            Semua Artikel & Panduan
          </h2>
          <p className="text-xs sm:text-sm text-[#8299A5] leading-relaxed">
            Jelajahi panduan destinasi, kuliner khas, tips pendakian, dan budaya Banyuwangi yang terkurasi.
          </p>
        </div>

        {/* Client Interactive Component */}
        <ArticleListClient
          initialArticles={initialResult.articles}
          initialPagination={initialResult.pagination}
          availableCategories={categories}
        />
      </main>

      <Footer />
    </div>
  );
}
