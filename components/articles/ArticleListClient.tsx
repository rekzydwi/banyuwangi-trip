"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { type TransformedArticle } from "@/lib/article-db";

const FALLBACK_COVER =
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80";

interface PaginationMeta {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

interface ArticleListClientProps {
  initialArticles: TransformedArticle[];
  initialPagination: PaginationMeta;
  availableCategories: string[];
}

export function ArticleListClient({
  initialArticles,
  initialPagination,
  availableCategories,
}: ArticleListClientProps) {
  const [articles, setArticles] = useState<TransformedArticle[]>(initialArticles);
  const [pagination, setPagination] = useState<PaginationMeta>(initialPagination);

  // Filter States
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      return sp.get("category") || "Semua";
    }
    return "Semua";
  });
  const [selectedTag, setSelectedTag] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      return sp.get("tag") || "";
    }
    return "";
  });
  const [selectedSort, setSelectedSort] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      return sp.get("sort") || "newest";
    }
    return "newest";
  });
  const [searchQuery, setSearchQuery] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      return sp.get("search") || "";
    }
    return "";
  });
  const [debouncedSearch, setDebouncedSearch] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      return sp.get("search") || "";
    }
    return "";
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isInitialMount = useRef(true);

  // 1. Debounce input pencarian (350ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // 3. Fetch artikel dari API publik dengan parameter lengkap
  const fetchArticles = useCallback(
    async (
      cat: string,
      tag: string,
      search: string,
      sort: string,
      pageNum: number
    ) => {
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        params.set("page", pageNum.toString());
        params.set("perPage", "9");

        if (cat && cat.toLowerCase() !== "semua") {
          params.set("category", cat);
        }
        if (tag.trim()) {
          params.set("tag", tag.trim());
        }
        if (search.trim()) {
          params.set("search", search.trim());
        }
        if (sort && sort !== "newest") {
          params.set("sort", sort);
        }

        // Sinkronkan ke URL browser tanpa reload halaman agar link dapat di-bookmark/dishare
        if (typeof window !== "undefined") {
          const urlParams = new URLSearchParams();
          if (cat && cat.toLowerCase() !== "semua") urlParams.set("category", cat);
          if (tag.trim()) urlParams.set("tag", tag.trim());
          if (search.trim()) urlParams.set("search", search.trim());
          if (sort && sort !== "newest") urlParams.set("sort", sort);
          if (pageNum > 1) urlParams.set("page", pageNum.toString());

          const newSearch = urlParams.toString();
          const newUrl = newSearch
            ? `${window.location.pathname}?${newSearch}`
            : window.location.pathname;
          window.history.replaceState(null, "", newUrl);
        }

        const res = await fetch(`/api/articles?${params.toString()}`);
        if (!res.ok) {
          throw new Error("Gagal mengambil data artikel dari server.");
        }

        const json = await res.json();
        setArticles(json.data || []);
        if (json.pagination) {
          setPagination(json.pagination);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan saat memuat artikel.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // 4. Trigger fetch saat filter kategori, tag, debouncedSearch, atau sort berubah (reset ke page 1)
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    fetchArticles(selectedCategory, selectedTag, debouncedSearch, selectedSort, 1);
  }, [selectedCategory, selectedTag, debouncedSearch, selectedSort, fetchArticles]);

  // Handle pergantian halaman (paginasi)
  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > pagination.totalPages) return;
    fetchArticles(selectedCategory, selectedTag, debouncedSearch, selectedSort, newPage);
    const listElement = document.getElementById("daftar-artikel");
    if (listElement) {
      listElement.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Reset seluruh filter
  const handleResetFilters = () => {
    setSelectedCategory("Semua");
    setSelectedTag("");
    setSearchQuery("");
    setDebouncedSearch("");
    setSelectedSort("newest");
    fetchArticles("Semua", "", "", "newest", 1);
  };

  const hasActiveFilter =
    selectedCategory !== "Semua" ||
    selectedTag.trim().length > 0 ||
    searchQuery.trim().length > 0 ||
    selectedSort !== "newest";

  return (
    <div id="daftar-artikel" className="space-y-8 scroll-mt-24">
      {/* ─── Search, Sort & Category Filter Section ─── */}
      <div className="space-y-5">
        {/* Search & Sort Row */}
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center gap-3">
          {/* Search Input Bar */}
          <div className="w-full relative flex-1">
            <svg
              className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari artikel destinasi, kuliner, tips, atau #tag..."
              className="w-full pl-11 pr-10 py-3 rounded-2xl border border-slate-200/90 bg-white text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 shadow-xs transition"
              aria-label="Cari artikel"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                title="Hapus pencarian"
                aria-label="Hapus kata kunci pencarian"
              >
                ✕
              </button>
            )}
          </div>

          {/* Sort Dropdown */}
          <div className="w-full sm:w-auto shrink-0 flex items-center gap-2">
            <label htmlFor="sort-select" className="text-xs font-semibold text-slate-500 whitespace-nowrap hidden sm:inline">
              Urutkan:
            </label>
            <select
              id="sort-select"
              value={selectedSort}
              onChange={(e) => setSelectedSort(e.target.value)}
              className="w-full sm:w-auto px-3.5 py-3 rounded-2xl border border-slate-200/90 bg-white text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 shadow-xs transition cursor-pointer"
              aria-label="Urutkan daftar artikel"
            >
              <option value="newest">Terbaru (Default)</option>
              <option value="popular">Terpopuler (Banyak Dibaca)</option>
              <option value="oldest">Terlama</option>
              <option value="title-asc">Judul A–Z</option>
            </select>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {/* Button Semua */}
          <button
            type="button"
            onClick={() => setSelectedCategory("Semua")}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              selectedCategory === "Semua"
                ? "bg-[#1B3A4B] text-white shadow-xs scale-102"
                : "bg-white text-[#274454] hover:bg-[#F3F8FA] border border-[#E2EAF0]"
            }`}
          >
            Semua Artikel
          </button>

          {/* Dynamic Categories from Published Articles */}
          {availableCategories.map((cat) => {
            const active = selectedCategory.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-[#3B9ECF] text-white shadow-xs scale-102"
                    : "bg-white text-[#274454] hover:bg-[#F3F8FA] border border-[#E2EAF0]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Active Filter Indicator & Reset Button */}
        {hasActiveFilter && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 pt-1">
            <span>Filter aktif:</span>

            {selectedCategory !== "Semua" && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 font-medium">
                <span>Kategori: {selectedCategory}</span>
                <button
                  type="button"
                  onClick={() => setSelectedCategory("Semua")}
                  className="hover:text-sky-950 font-bold cursor-pointer"
                  title="Hapus filter kategori"
                  aria-label="Hapus filter kategori"
                >
                  ×
                </button>
              </span>
            )}

            {selectedTag && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 font-medium">
                <span>Tag: #{selectedTag}</span>
                <button
                  type="button"
                  onClick={() => setSelectedTag("")}
                  className="hover:text-teal-950 font-bold cursor-pointer"
                  title="Hapus filter tag"
                  aria-label="Hapus filter tag"
                >
                  ×
                </button>
              </span>
            )}

            {searchQuery.trim() && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 font-medium">
                <span>Cari: &ldquo;{searchQuery}&rdquo;</span>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="hover:text-slate-950 font-bold cursor-pointer"
                  title="Hapus pencarian"
                  aria-label="Hapus kata kunci pencarian"
                >
                  ×
                </button>
              </span>
            )}

            {selectedSort !== "newest" && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                <span>
                  Urutan:{" "}
                  {selectedSort === "popular"
                    ? "Terpopuler"
                    : selectedSort === "oldest"
                    ? "Terlama"
                    : "A–Z"}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSort("newest")}
                  className="hover:text-amber-950 font-bold cursor-pointer"
                  title="Kembalikan urutan default"
                  aria-label="Kembalikan urutan default"
                >
                  ×
                </button>
              </span>
            )}

            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs text-rose-600 hover:text-rose-700 font-semibold underline underline-offset-2 ml-1 cursor-pointer"
            >
              Reset Semua
            </button>
          </div>
        )}
      </div>

      {/* ─── Loading State Skeleton ─── */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs animate-pulse"
            >
              <div className="aspect-[16/10] bg-slate-200" />
              <div className="p-5 space-y-3">
                <div className="h-3.5 bg-slate-200 rounded w-1/3" />
                <div className="h-5 bg-slate-200 rounded w-4/5" />
                <div className="h-3.5 bg-slate-100 rounded w-full" />
                <div className="h-3.5 bg-slate-100 rounded w-2/3" />
                <div className="pt-4 border-t border-slate-100 flex justify-between">
                  <div className="h-3 bg-slate-200 rounded w-1/4" />
                  <div className="h-3 bg-slate-200 rounded w-1/4" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ─── Error State ─── */}
      {error && !loading && (
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center max-w-md mx-auto">
          <p className="text-xs sm:text-sm text-rose-800 font-medium mb-3">
            {error}
          </p>
          <button
            type="button"
            onClick={() =>
              fetchArticles(selectedCategory, selectedTag, debouncedSearch, selectedSort, pagination.page)
            }
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* ─── Empty State ─── */}
      {!loading && !error && articles.length === 0 && (
        <div className="py-16 text-center max-w-md mx-auto bg-white rounded-3xl border border-slate-200/80 p-8 shadow-xs">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-sky-50 text-sky-500 flex items-center justify-center text-2xl">
            🏝️
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-1">
            Tidak ada artikel ditemukan
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed mb-6">
            {hasActiveFilter
              ? "Tidak ada artikel yang cocok dengan filter atau kata kunci pencarian Anda. Coba reset filter atau gunakan kata kunci lain."
              : "Belum ada artikel panduan wisata yang diterbitkan saat ini. Silakan kunjungi kembali nanti."}
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition shadow-xs cursor-pointer"
            >
              <span>Reset Semua Filter</span>
            </button>
          )}
        </div>
      )}

      {/* ─── Responsive Article Grid (3 Columns) ─── */}
      {!loading && !error && articles.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
          {articles.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      )}

      {/* ─── Pagination Controls ─── */}
      {!loading && !error && pagination.totalPages > 1 && (
        <div className="pt-8 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-slate-500 font-medium order-2 sm:order-1">
            Menampilkan halaman{" "}
            <span className="font-bold text-slate-800">{pagination.page}</span> dari{" "}
            <span className="font-bold text-slate-800">
              {pagination.totalPages}
            </span>{" "}
            (Total {pagination.total} artikel)
          </p>

          <nav
            aria-label="Paginasi Halaman Artikel"
            className="flex items-center gap-1.5 order-1 sm:order-2"
          >
            {/* Prev Button */}
            <button
              type="button"
              onClick={() => handlePageChange(pagination.page - 1)}
              disabled={pagination.page <= 1}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-2xs"
              aria-label="Halaman sebelumnya"
            >
              Sebelumnya
            </button>

            {/* Page Number Buttons */}
            {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map(
              (pageNum) => {
                const isActive = pageNum === pagination.page;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => handlePageChange(pageNum)}
                    className={`min-w-9 h-9 rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer ${
                      isActive
                        ? "bg-[#1B3A4B] text-white scale-102"
                        : "bg-white text-[#274454] hover:bg-[#F3F8FA] border border-[#E2EAF0]"
                    }`}
                    aria-label={`Ke halaman ${pageNum}`}
                    aria-current={isActive ? "page" : undefined}
                  >
                    {pageNum}
                  </button>
                );
              }
            )}

            {/* Next Button */}
            <button
              type="button"
              onClick={() => handlePageChange(pagination.page + 1)}
              disabled={pagination.page >= pagination.totalPages}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#E2EAF0] bg-white text-[#274454] hover:bg-[#F3F8FA] disabled:opacity-40 disabled:cursor-not-allowed transition shadow-2xs"
              aria-label="Halaman berikutnya"
            >
              Berikutnya
            </button>
          </nav>
        </div>
      )}
    </div>
  );
}

// ─── Sub-Komponen: Kartu Artikel ──────────────────────────────────────────────
function ArticleCard({ article }: { article: TransformedArticle }) {
  const [imgSrc, setImgSrc] = useState(
    article.coverImage?.trim() ? article.coverImage : FALLBACK_COVER
  );

  return (
    <article className="group flex flex-col bg-white rounded-2xl border border-[#E2EAF0] overflow-hidden shadow-xs hover:border-[#3B9ECF]/60 hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
      {/* Cover Image Container */}
      <Link
        href={`/artikel/${encodeURIComponent(article.slug)}`}
        className="relative aspect-[16/10] w-full overflow-hidden bg-[#F3F8FA] block"
      >
        <Image
          src={imgSrc}
          alt={article.coverImageAlt || article.title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
          onError={() => setImgSrc(FALLBACK_COVER)}
        />
        <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
          <span className="inline-block text-[11px] font-bold text-[#1B3A4B] bg-white/95 backdrop-blur-xs px-2.5 py-0.5 rounded-md border border-[#E2EAF0] shadow-2xs">
            {article.category}
          </span>
          {article.featured && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-100/90 backdrop-blur-xs px-2 py-0.5 rounded-md border border-amber-200/80 shadow-2xs">
              <span>★</span>
              <span>Pilihan Editor</span>
            </span>
          )}
        </div>
      </Link>

      {/* Card Body */}
      <div className="p-5 sm:p-6 flex flex-col flex-1">
        {/* Meta Header */}
        <div className="flex items-center gap-2 text-[11px] text-[#8299A5] mb-2.5 font-medium flex-wrap">
          <span>{article.date}</span>
          <span>•</span>
          <span>{article.readTime}</span>
          {article.views > 0 && (
            <>
              <span>•</span>
              <span className="flex items-center gap-0.5 text-[#8299A5]">
                <span>👁️</span> <span>{article.views}</span>
              </span>
            </>
          )}
        </div>

        {/* Title */}
        <h3 className="text-base sm:text-lg font-bold text-[#1B3A4B] group-hover:text-[#3B9ECF] transition-colors line-clamp-2 leading-snug mb-2.5">
          <Link href={`/artikel/${encodeURIComponent(article.slug)}`}>
            {article.title}
          </Link>
        </h3>

        {/* Excerpt */}
        <p className="text-xs sm:text-sm text-[#8299A5] line-clamp-2 leading-relaxed mb-5 flex-1">
          {article.excerpt}
        </p>

        {/* Card Footer: Author & Read More Link */}
        <div className="pt-3.5 border-t border-[#E2EAF0] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 min-w-0 pr-2">
            {article.authorImage ? (
              <img
                src={article.authorImage}
                alt={article.authorName}
                className="w-5 h-5 rounded-full object-cover shrink-0"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div className="w-5 h-5 rounded-full bg-[#3B9ECF] text-white font-bold flex items-center justify-center text-[10px] shrink-0">
                {article.authorName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="text-[#8299A5] font-medium truncate">
              {article.authorName}
            </span>
          </div>

          <Link
            href={`/artikel/${encodeURIComponent(article.slug)}`}
            className="font-bold text-[#3B9ECF] hover:text-[#274454] inline-flex items-center shrink-0"
          >
            <span>Baca Selengkapnya</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
