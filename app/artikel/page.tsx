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
  title: "Artikel & Panduan Wisata Banyuwangi | Trip Banyuwangi",
  description:
    "Temukan panduan lengkap wisata alam Kawah Ijen, Baluran, Pulau Menjangan, kuliner khas, dan tips perjalanan terlengkap di Banyuwangi.",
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
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <Navbar />

      {/* ─── 1. HERO SECTION: ARTIKEL UNGGULAN ─── */}
      <section className="bg-[#0a1626] text-white border-b border-white/10 relative overflow-hidden">
        {/* Subtle glow ambient */}
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-10 w-80 h-80 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 md:py-20 relative z-10">
          {featuredArticle ? (
            /* Layout Hero: Ada Artikel Unggulan / Terbaru */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Kolom Teks (7 cols) */}
              <div className="lg:col-span-7 space-y-4 sm:space-y-5 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-sky-400 bg-sky-500/20 border border-sky-400/30 px-3 py-1 rounded-full">
                    {featuredArticle.featured ? "★ ARTIKEL UNGGULAN" : "— ARTIKEL TERBARU —"}
                  </span>
                  <span className="text-xs text-slate-400">•</span>
                  <span className="text-xs font-semibold text-slate-300">
                    {featuredArticle.category}
                  </span>
                  <span className="text-xs text-slate-400">•</span>
                  <span className="text-xs text-slate-400">
                    {featuredArticle.readTime}
                  </span>
                </div>

                <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight text-white">
                  <Link
                    href={`/artikel/${featuredArticle.slug}`}
                    className="hover:text-sky-300 transition-colors"
                  >
                    {featuredArticle.title}
                  </Link>
                </h1>

                <p className="text-xs sm:text-sm md:text-base text-slate-300 leading-relaxed line-clamp-3">
                  {featuredArticle.excerpt}
                </p>

                {/* Author & CTA */}
                <div className="pt-2 flex flex-wrap items-center gap-4 sm:gap-6">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-sky-600 text-white font-bold flex items-center justify-center text-xs shadow-xs">
                      {featuredArticle.authorName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-200">
                        {featuredArticle.authorName}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {featuredArticle.date}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/artikel/${featuredArticle.slug}`}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs sm:text-sm shadow-md transition-all active:scale-98"
                  >
                    <span>Baca Artikel</span>
                    <span>→</span>
                  </Link>
                </div>
              </div>

              {/* Kolom Gambar (5 cols) */}
              <div className="lg:col-span-5">
                <Link
                  href={`/artikel/${featuredArticle.slug}`}
                  className="group block relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-slate-900"
                >
                  <Image
                    src={featuredArticle.coverImage || FALLBACK_HERO_IMAGE}
                    alt={featuredArticle.coverImageAlt || featuredArticle.title}
                    fill
                    sizes="(max-width: 1024px) 100vw, 40vw"
                    priority
                    className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-slate-950/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                </Link>
              </div>
            </div>
          ) : (
            /* Layout Hero: Belum Ada Artikel Published */
            <div className="max-w-3xl mx-auto text-center space-y-4">
              <span className="text-xs font-bold uppercase tracking-widest text-sky-400 block">
                — EXPLORE BANYUWANGI —
              </span>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                Destinasi & Panduan Wisata
              </h1>
              <p className="text-xs sm:text-sm md:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
                Temukan destinasi wisata alam, budaya, dan kuliner terbaik di Banyuwangi. Panduan lengkap untuk perjalanan tak terlupakan.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ─── 2. MAIN CONTENT: DAFTAR ARTIKEL DENGAN FILTER & SEARCH ─── */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 w-full flex-1">
        <div className="text-center max-w-xl mx-auto mb-8 sm:mb-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mb-2">
            Semua Artikel & Panduan
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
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
