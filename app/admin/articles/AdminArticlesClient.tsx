"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { type ArticleBlock, type ArticleStatusValue, PREDEFINED_CATEGORIES } from "@/lib/article-cms";
import { ArticleContentRenderer } from "@/components/articles/ArticleContentRenderer";

interface ArticleItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  readTime: string;
  readingTimeMinutes: number;
  date: string;
  coverImage: string;
  coverImageAlt: string | null;
  coverImagePublicId: string | null;
  featured: boolean;
  status: ArticleStatusValue;
  tags: string[];
  authorName: string;
  authorRole: string | null;
  authorImage: string | null;
  content: ArticleBlock[];
  scheduledAt: string | null;
  publishedAt: string | null;
  views?: number;
  createdAt: string;
  updatedAt: string;
}

interface PaginationMeta {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

interface StatusCounts {
  all: number;
  draft: number;
  scheduled: number;
  published: number;
  archived: number;
}

const FALLBACK_COVER =
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80";

export function AdminArticlesClient() {
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    perPage: 12,
    total: 0,
    totalPages: 1,
  });

  const [counts, setCounts] = useState<StatusCounts>({
    all: 0,
    draft: 0,
    scheduled: 0,
    published: 0,
    archived: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Notifikasi
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Modal Preview
  const [previewArticle, setPreviewArticle] = useState<ArticleItem | null>(null);

  // Modal Delete
  const [deletingArticle, setDeletingArticle] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkOperating, setIsBulkOperating] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Hanya hitung ID artikel yang saat ini sedang tampil di halaman
  const visibleArticleIds = articles.map((a) => a.id);
  const isAllVisibleSelected =
    visibleArticleIds.length > 0 &&
    visibleArticleIds.every((id) => selectedIds.includes(id));

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (isAllVisibleSelected) {
      // Batalkan pilihan semua artikel yang tampil
      setSelectedIds([]);
    } else {
      // Pilih HANYA artikel yang saat ini sedang tampil di tabel
      setSelectedIds(visibleArticleIds);
    }
  };

  // Reset pilihan ketika tab status, kategori, pencarian, atau halaman berubah selama render
  const filtersKey = `${statusFilter}|${categoryFilter}|${debouncedSearch}|${pagination.page}`;
  const [prevFiltersKey, setPrevFiltersKey] = useState(filtersKey);
  if (prevFiltersKey !== filtersKey) {
    setPrevFiltersKey(filtersKey);
    setSelectedIds([]);
  }

  const handleBulkAction = async (action: "publish" | "archive" | "draft" | "delete") => {
    if (selectedIds.length === 0) return;
    setIsBulkOperating(true);
    try {
      const res = await fetch("/api/admin/articles/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memproses aksi massal");

      let successMsg = data.message || "Aksi massal berhasil diproses";
      if (action === "delete" && data.cloudinary) {
        successMsg += ` (${data.cloudinary.cleaned} aset gambar Cloudinary dibersihkan)`;
      }

      showNotification("success", successMsg);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      fetchArticles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan aksi massal";
      showNotification("error", msg);
    } finally {
      setIsBulkOperating(false);
    }
  };

  const showNotification = (type: "success" | "error", message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPagination((p) => ({ ...p, page: 1 }));
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Fetch articles dari API
  const fetchArticles = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      params.set("page", pagination.page.toString());
      params.set("perPage", pagination.perPage.toString());

      if (debouncedSearch.trim()) {
        params.set("search", debouncedSearch.trim());
      }
      if (statusFilter && statusFilter !== "ALL") {
        params.set("status", statusFilter);
      }
      if (categoryFilter && categoryFilter !== "ALL") {
        params.set("category", categoryFilter);
      }

      const res = await fetch(`/api/admin/articles?${params.toString()}`, {
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`Gagal memuat artikel (${res.status} ${res.statusText})`);
      }

      const json = await res.json();
      setArticles(json.data || []);
      if (json.pagination) {
        setPagination(json.pagination);
      }
      if (json.counts) {
        setCounts(json.counts);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat memuat artikel.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.perPage, debouncedSearch, statusFilter, categoryFilter]);

  useEffect(() => {
    let ignore = false;
    const run = async () => {
      if (!ignore) {
        await fetchArticles();
      }
    };
    void run();
    return () => {
      ignore = true;
    };
  }, [fetchArticles]);

  // Handle Hapus Artikel
  const handleConfirmDelete = async () => {
    if (!deletingArticle) return;
    setIsDeleting(true);

    try {
      const res = await fetch(`/api/admin/articles/${deletingArticle.id}`, {
        method: "DELETE",
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal menghapus artikel.");
      }

      showNotification("success", `Artikel "${deletingArticle.title}" berhasil dihapus.`);
      setDeletingArticle(null);
      fetchArticles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menghapus artikel.";
      showNotification("error", msg);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ─── Notification Banner ─────────────────────────────────────────── */}
      {notification && (
        <div
          role="alert"
          className={`p-3 sm:p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between border animate-in slide-in-from-top duration-200 ${
            notification.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <div className="flex items-center gap-2">
            <span>{notification.type === "success" ? "✓" : "⚠"}</span>
            <span>{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="hover:opacity-70 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ─── 1. STATISTIK METRICS BAR (5 KARTU) ──────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {/* Total Artikel */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 sm:p-3.5 shadow-2xs">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Artikel
          </span>
          <p className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5">
            {counts.all}
          </p>
          <span className="text-[11px] text-slate-500">Semua status</span>
        </div>

        {/* Draft */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 sm:p-3.5 shadow-2xs">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Draft
          </span>
          <p className="text-xl sm:text-2xl font-black text-slate-700 mt-0.5">
            {counts.draft}
          </p>
          <span className="text-[11px] text-slate-500">Belum dipublikasikan</span>
        </div>

        {/* Terjadwal */}
        <div className="bg-white rounded-xl border border-amber-200 bg-amber-50/20 p-3 sm:p-3.5 shadow-2xs">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-amber-700">
            Terjadwal
          </span>
          <p className="text-xl sm:text-2xl font-black text-amber-900 mt-0.5">
            {counts.scheduled}
          </p>
          <span className="text-[11px] text-amber-700">Menunggu jam tayang</span>
        </div>

        {/* Terpublikasi */}
        <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/20 p-3 sm:p-3.5 shadow-2xs">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Terpublikasi
          </span>
          <p className="text-xl sm:text-2xl font-black text-emerald-900 mt-0.5">
            {counts.published}
          </p>
          <span className="text-[11px] text-emerald-700">Tayang di website</span>
        </div>

        {/* Diarsipkan */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 sm:p-3.5 shadow-2xs">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Diarsipkan
          </span>
          <p className="text-xl sm:text-2xl font-black text-slate-600 mt-0.5">
            {counts.archived}
          </p>
          <span className="text-[11px] text-slate-500">Dinonaktifkan</span>
        </div>
      </div>

      {/* ─── 2. HEADER ACTION BAR ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Daftar Artikel Wisata
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Kelola seluruh konten panduan wisata, ubah naskah, atau tulis artikel baru.
          </p>
        </div>

        <Link
          href="/admin/articles/new"
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs shadow-emerald-600/20 transition cursor-pointer shrink-0"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          <span>+ Tulis Artikel Baru</span>
        </Link>
      </div>

      {/* ─── 3. FILTER & SEARCH CONTROLS ─────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {/* Search Box */}
          <div className="flex-1 relative">
            <svg
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari berdasarkan judul, slug, penulis, atau kata kunci..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
            />
          </div>

          {/* Kategori Filter */}
          <div className="w-full sm:w-52 shrink-0">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 cursor-pointer"
            >
              <option value="ALL">Semua Kategori</option>
              {PREDEFINED_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-100 text-xs font-semibold">
          <span className="text-slate-400 mr-1 text-[11px] uppercase tracking-wider">Status:</span>
          {[
            { key: "ALL", label: `Semua (${counts.all})` },
            { key: "DRAFT", label: `Draft (${counts.draft})` },
            { key: "SCHEDULED", label: `Terjadwal (${counts.scheduled})` },
            { key: "PUBLISHED", label: `Terpublikasi (${counts.published})` },
            { key: "ARCHIVED", label: `Arsip (${counts.archived})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusFilter(tab.key);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              className={`h-8 px-2.5 sm:px-3 rounded-lg text-xs transition cursor-pointer ${
                statusFilter === tab.key
                  ? "bg-emerald-600 text-white shadow-2xs font-bold"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 font-medium"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ─── 3b. FLOATING BULK ACTIONS TOOLBAR ────────────────────────────── */}
      {selectedIds.length > 0 && (
        <div className="bg-slate-900 text-white px-3.5 py-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2.5 shadow-lg border border-slate-800 animate-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-2.5">
            <span className="w-5 h-5 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center text-[11px] font-black">
              {selectedIds.length}
            </span>
            <span className="text-xs font-semibold text-slate-200">
              {selectedIds.length} artikel terpilih
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
            >
              Batalkan
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isBulkOperating}
              onClick={() => handleBulkAction("publish")}
              className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shadow-xs inline-flex items-center gap-1"
            >
              <span>🚀</span>
              <span>Tayangkan</span>
            </button>
            <button
              type="button"
              disabled={isBulkOperating}
              onClick={() => handleBulkAction("draft")}
              className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition disabled:opacity-50 cursor-pointer border border-slate-700"
            >
              Draft
            </button>
            <button
              type="button"
              disabled={isBulkOperating}
              onClick={() => handleBulkAction("archive")}
              className="h-8 px-2.5 rounded-lg bg-purple-900/60 hover:bg-purple-800 text-purple-200 text-xs font-bold transition disabled:opacity-50 cursor-pointer border border-purple-800"
            >
              Arsipkan
            </button>
            <button
              type="button"
              disabled={isBulkOperating}
              onClick={() => setConfirmBulkDelete(true)}
              className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shadow-xs inline-flex items-center gap-1"
            >
              <span>🗑️</span>
              <span>Hapus Massal</span>
            </button>
          </div>
        </div>
      )}

      {/* ─── 4. TABEL ARTIKEL ────────────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        {loading ? (
          /* Loading State Skeleton */
          <div className="p-6 sm:p-8 space-y-3.5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3.5 animate-pulse">
                <div className="w-14 h-10 bg-slate-100 rounded-lg shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 bg-slate-100 rounded w-1/3" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                </div>
                <div className="w-16 h-5 bg-slate-100 rounded-md" />
              </div>
            ))}
          </div>
        ) : error ? (
          /* Error State */
          <div className="p-8 sm:p-10 text-center space-y-3">
            <span className="text-3xl">⚠️</span>
            <p className="text-xs sm:text-sm font-bold text-slate-800">{error}</p>
            <button
              type="button"
              onClick={fetchArticles}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Coba Muat Ulang
            </button>
          </div>
        ) : articles.length === 0 ? (
          /* Empty State */
          <div className="p-10 sm:p-12 text-center space-y-3.5">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl mx-auto shadow-xs">
              📝
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">Belum Ada Artikel</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                {debouncedSearch || statusFilter !== "ALL" || categoryFilter !== "ALL"
                  ? "Tidak ada artikel yang cocok dengan filter atau kata kunci pencarian Anda."
                  : "Mulai tulis artikel panduan wisata pertama Anda untuk menarik lebih banyak wisatawan ke Banyuwangi."}
              </p>
            </div>
            <div>
              <Link
                href="/admin/articles/new"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition"
              >
                + Tulis Artikel Baru Sekarang
              </Link>
            </div>
          </div>
        ) : (
          /* Tabel Konten */
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-400 select-none">
                <tr>
                  <th className="py-2.5 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={isAllVisibleSelected}
                      onChange={handleSelectAll}
                      aria-label="Pilih semua artikel di halaman ini"
                      className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-3 w-16">Cover</th>
                  <th className="py-2.5 px-3 min-w-[200px]">Judul & Ringkasan</th>
                  <th className="py-2.5 px-3 w-32">Kategori & Tags</th>
                  <th className="py-2.5 px-3 w-28">Penulis</th>
                  <th className="py-2.5 px-3 w-32">Tanggal / Jadwal</th>
                  <th className="py-2.5 px-3 w-24 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {articles.map((art) => {
                  const statusConfig = {
                    DRAFT: { label: "Draft", style: "bg-slate-100 text-slate-700 border-slate-200" },
                    SCHEDULED: { label: "Terjadwal", style: "bg-amber-50 text-amber-800 border-amber-200" },
                    PUBLISHED: { label: "Tayang", style: "bg-emerald-50 text-emerald-800 border-emerald-200" },
                    ARCHIVED: { label: "Arsip", style: "bg-purple-50 text-purple-700 border-purple-200" },
                  }[art.status] || { label: art.status, style: "bg-slate-100 text-slate-700 border-slate-200" };

                  return (
                    <tr
                      key={art.id}
                      className={`hover:bg-slate-50/60 transition group ${
                        selectedIds.includes(art.id) ? "bg-emerald-50/40" : ""
                      }`}
                    >
                      {/* Checkbox Select */}
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(art.id)}
                          onChange={() => handleToggleSelect(art.id)}
                          aria-label={`Pilih artikel ${art.title}`}
                          className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                      </td>

                      {/* Cover Thumbnail */}
                      <td className="py-2.5 px-3">
                        <div className="relative w-14 h-10 rounded-md overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                          <img
                            src={art.coverImage || FALLBACK_COVER}
                            alt={art.coverImageAlt || art.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </td>

                      {/* Judul & Ringkasan */}
                      <td className="py-2.5 px-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900 group-hover:text-emerald-700 transition line-clamp-1 text-xs sm:text-sm">
                              {art.title}
                            </span>
                            {art.featured && (
                              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded shrink-0">
                                ★ Pilihan
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            <span className="font-mono">/{art.slug}</span>
                            <span>•</span>
                            <span className="text-slate-500 font-medium inline-flex items-center gap-1">
                              👁️ {art.views || 0} tayangan
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 line-clamp-1">
                            {art.excerpt}
                          </p>
                        </div>
                      </td>

                      {/* Kategori & Tags */}
                      <td className="py-2.5 px-3">
                        <div className="space-y-1">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {art.category}
                          </span>
                          {art.tags && art.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {art.tags.slice(0, 2).map((tag) => (
                                <span key={tag} className="text-[10px] text-slate-400">
                                  #{tag}
                                </span>
                              ))}
                              {art.tags.length > 2 && (
                                <span className="text-[10px] text-slate-400">
                                  +{art.tags.length - 2}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Penulis & Waktu Baca */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-semibold text-slate-800">{art.authorName}</p>
                        <p className="text-[11px] text-slate-400">{art.readTime}</p>
                      </td>

                      {/* Tanggal / Jadwal */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {art.status === "SCHEDULED" && art.scheduledAt ? (
                          <div className="text-amber-800 font-medium">
                            <p className="text-[11px] font-bold">Terbit pada:</p>
                            <p className="text-[11px]">{new Date(art.scheduledAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })} WIB</p>
                          </div>
                        ) : (
                          <p className="text-slate-600">{art.date}</p>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusConfig.style}`}>
                          {statusConfig.label}
                        </span>
                      </td>

                      {/* Aksi */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {/* Preview Button */}
                          <button
                            type="button"
                            onClick={() => setPreviewArticle(art)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
                            title="Pratinjau Artikel"
                          >
                            👁️
                          </button>

                          {/* Edit Button */}
                          <Link
                            href={`/admin/articles/${art.id}/edit`}
                            className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                            title="Edit Artikel"
                          >
                            ✏️
                          </Link>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => setDeletingArticle({ id: art.id, title: art.title })}
                            className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition cursor-pointer"
                            title="Hapus Artikel"
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ─── 5. PAGINATION BAR ─────────────────────────────────────────── */}
        {!loading && !error && pagination.totalPages > 1 && (
          <div className="p-3 sm:p-3.5 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-500">
            <div>
              Menampilkan Halaman <span className="font-bold text-slate-800">{pagination.page}</span> dari{" "}
              <span className="font-bold text-slate-800">{pagination.totalPages}</span> ({pagination.total} total artikel)
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              >
                Sebelumnya
              </button>

              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              >
                Selanjutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── MODAL 1: PRATINJAU ARTIKEL (PREVIEW) ─────────────────────────── */}
      {previewArticle && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl space-y-6">
            <div className="sticky top-0 bg-white/95 backdrop-blur-sm p-4 border-b border-slate-100 flex items-center justify-between z-10">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Pratinjau Artikel: /{previewArticle.slug}
              </span>
              <button
                type="button"
                onClick={() => setPreviewArticle(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-6 md:p-7 space-y-4 sm:space-y-5">
              {/* Header Artikel */}
              <div className="space-y-2.5 pb-4 sm:pb-5 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
                    {previewArticle.category}
                  </span>
                  <span className="text-xs text-slate-400">•</span>
                  <span className="text-xs text-slate-500 font-semibold">{previewArticle.readTime}</span>
                </div>

                <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 leading-tight">
                  {previewArticle.title}
                </h1>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed italic">
                  {previewArticle.excerpt}
                </p>

                <div className="flex items-center gap-3 pt-1 sm:pt-2">
                  <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center">
                    {previewArticle.authorName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">{previewArticle.authorName}</p>
                    <p className="text-[10px] text-slate-400">{previewArticle.date}</p>
                  </div>
                </div>
              </div>

              {/* Cover */}
              {previewArticle.coverImage && (
                <div className="aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img src={previewArticle.coverImage} alt={previewArticle.title} className="w-full h-full object-cover" />
                </div>
              )}

              {/* Konten Blok */}
              <div className="pt-2">
                <ArticleContentRenderer blocks={previewArticle.content} preview={true} />
              </div>
            </div>

            <div className="p-3.5 sm:p-4 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2">
              <Link
                href={`/admin/articles/${previewArticle.id}/edit`}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs"
              >
                ✏️ Edit Artikel Ini
              </Link>
              <button
                type="button"
                onClick={() => setPreviewArticle(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: KONFIRMASI HAPUS ARTIKEL ────────────────────────────── */}
      {deletingArticle && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="w-11 h-11 rounded-full bg-red-50 text-red-600 flex items-center justify-center text-xl">
              🗑️
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Hapus Artikel Ini?
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Anda akan menghapus artikel <strong>&ldquo;{deletingArticle.title}&rdquo;</strong> secara permanen. Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingArticle(null)}
                disabled={isDeleting}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {isDeleting ? "Menghapus..." : "Ya, Hapus Artikel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: KONFIRMASI HAPUS MASSAL (BULK DELETE) ───────────────── */}
      {confirmBulkDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="w-11 h-11 rounded-full bg-red-50 text-red-600 flex items-center justify-center text-xl">
              ⚠️
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Hapus {selectedIds.length} Artikel Terpilih?
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Anda akan menghapus secara permanen <strong>{selectedIds.length} artikel</strong> yang telah dipilih beserta aset gambarnya di Cloudinary (jika tidak digunakan artikel lain). Tindakan ini tidak dapat dipulihkan.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(false)}
                disabled={isBulkOperating}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleBulkAction("delete")}
                disabled={isBulkOperating}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {isBulkOperating ? "Menghapus Massal..." : `Ya, Hapus ${selectedIds.length} Artikel`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
