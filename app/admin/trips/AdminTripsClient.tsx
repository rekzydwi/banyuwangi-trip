"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { TripFormModal, type TripFormData } from "./TripFormModal";
import { TripDeleteModal } from "./TripDeleteModal";
import { TripTiersModal } from "./TripTiersModal";
import { TripSchedulesModal } from "./TripSchedulesModal";

interface PackageTierSummary {
  id: string;
  name: string;
  basePrice: string | number;
  pricingType: string;
}

interface TripItem {
  id: string;
  title: string;
  slug: string;
  tagline: string | null;
  description: string;
  category: string;
  durationDays: number;
  durationNights: number;
  durationLabel: string;
  meetingPointName: string;
  meetingPointAddress: string;
  meetingPointLat: string | number | null;
  meetingPointLng: string | number | null;
  includes: string[];
  excludes: string[];
  highlights: string[];
  termsAndConditions: string | null;
  cancellationPolicy: string | null;
  coverImage: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  isFeatured: boolean;
  sortOrder: number;
  seoTitle: string | null;
  seoDescription: string | null;
  createdAt: string;
  updatedAt: string;
  packageTiers?: PackageTierSummary[];
  _count: {
    packageTiers: number;
    schedules: number;
    bookings: number;
  };
}

interface PaginationMeta {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

export function AdminTripsClient() {
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    perPage: 20,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Notifications
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState<TripFormData | null>(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingTrip, setDeletingTrip] = useState<{
    id: string;
    title: string;
    slug: string;
  } | null>(null);

  const [isTiersOpen, setIsTiersOpen] = useState(false);
  const [selectedTripForTiers, setSelectedTripForTiers] = useState<{
    id: string;
    title: string;
    slug: string;
    category?: string;
    durationLabel?: string;
  } | null>(null);

  function handleManageTiers(trip: TripItem) {
    setSelectedTripForTiers({
      id: trip.id,
      title: trip.title,
      slug: trip.slug,
      category: trip.category,
      durationLabel: trip.durationLabel,
    });
    setIsTiersOpen(true);
  }

  const [isSchedulesOpen, setIsSchedulesOpen] = useState(false);
  const [selectedTripForSchedules, setSelectedTripForSchedules] = useState<{
    id: string;
    title: string;
    slug: string;
    category?: string;
    durationLabel?: string;
  } | null>(null);

  function handleManageSchedules(trip: TripItem) {
    setSelectedTripForSchedules({
      id: trip.id,
      title: trip.title,
      slug: trip.slug,
      category: trip.category,
      durationLabel: trip.durationLabel,
    });
    setIsSchedulesOpen(true);
  }

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPagination((p) => ({ ...p, page: 1 }));
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Auto-dismiss notification after 4s
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  const fetchTrips = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.append("status", statusFilter);
      if (categoryFilter !== "ALL") params.append("category", categoryFilter);
      if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());
      params.append("page", pagination.page.toString());
      params.append("perPage", "20");

      const res = await fetch(`/api/admin/trips?${params.toString()}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat daftar paket wisata.");
      }

      setTrips(data.data || []);
      if (data.pagination) {
        setPagination(data.pagination);
      }
    } catch (err) {
      console.error("[AdminTripsClient fetch error]:", err);
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memuat data."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, debouncedSearch, pagination.page]);

  useEffect(() => {
    let ignore = false;
    const run = async () => {
      if (!ignore) {
        await fetchTrips();
      }
    };
    void run();
    return () => {
      ignore = true;
    };
  }, [fetchTrips]);

  // Helper formatting currency
  function formatCurrency(val: number | string | null | undefined): string {
    if (val === null || val === undefined) return "Belum diatur";
    const num = Number(val);
    if (isNaN(num) || num <= 0) return "Belum diatur";
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(num);
  }

  // Format date helper
  function formatDate(iso: string): string {
    try {
      return new Date(iso).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "-";
    }
  }

  // Find lowest price
  function getStartingPrice(trip: TripItem): string {
    if (!trip.packageTiers || trip.packageTiers.length === 0) {
      return "Belum diatur";
    }
    const prices = trip.packageTiers
      .map((t) => Number(t.basePrice))
      .filter((p) => !isNaN(p) && p > 0);
    if (prices.length === 0) return "Belum diatur";
    const min = Math.min(...prices);
    return `Mulai ${formatCurrency(min)}`;
  }

  function handleCreateClick() {
    setSelectedTrip(null);
    setIsFormOpen(true);
  }

  function handleEditClick(trip: TripItem) {
    const formData: TripFormData = {
      id: trip.id,
      title: trip.title,
      slug: trip.slug,
      tagline: trip.tagline || "",
      description: trip.description,
      category: trip.category,
      durationDays: trip.durationDays,
      durationNights: trip.durationNights,
      durationLabel: trip.durationLabel,
      meetingPointName: trip.meetingPointName,
      meetingPointAddress: trip.meetingPointAddress,
      meetingPointLat:
        trip.meetingPointLat !== null ? Number(trip.meetingPointLat) : null,
      meetingPointLng:
        trip.meetingPointLng !== null ? Number(trip.meetingPointLng) : null,
      includes: trip.includes,
      excludes: trip.excludes,
      highlights: trip.highlights,
      termsAndConditions: trip.termsAndConditions || "",
      cancellationPolicy: trip.cancellationPolicy || "",
      coverImage: trip.coverImage,
      status: trip.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
      isFeatured: trip.isFeatured,
      sortOrder: trip.sortOrder,
      seoTitle: trip.seoTitle || "",
      seoDescription: trip.seoDescription || "",
    };
    setSelectedTrip(formData);
    setIsFormOpen(true);
  }

  function handleDeleteClick(trip: TripItem) {
    setDeletingTrip({
      id: trip.id,
      title: trip.title,
      slug: trip.slug,
    });
    setIsDeleteOpen(true);
  }

  // Categories list
  const availableCategories = Array.from(
    new Set(trips.map((t) => t.category).filter(Boolean))
  );

  return (
    <div className="space-y-6">
      {/* ─── Notification Banner ─────────────────────────────────────────── */}
      {notification && (
        <div
          role="alert"
          className={`p-4 rounded-xl text-xs font-semibold flex items-center justify-between border animate-in slide-in-from-top duration-200 ${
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

      {/* ─── Header Action Bar ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">
            Kelola Paket Wisata
          </h2>
          <p className="mt-1 text-xs md:text-sm text-slate-500">
            Daftar, buat baru, edit informasi paket, serta kelola status publikasi.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCreateClick}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs md:text-sm font-semibold shadow-xs shadow-emerald-600/20 transition cursor-pointer shrink-0"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          <span>+ Tambah Paket Baru</span>
        </button>
      </div>

      {/* ─── Filter & Search Section ──────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5 shadow-xs space-y-4">
        {/* Top Controls: Search and Category */}
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Search Box */}
          <div className="flex-1 relative">
            <svg
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
              />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari berdasarkan judul atau slug paket..."
              className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
              >
                ✕
              </button>
            )}
          </div>

          {/* Category Dropdown */}
          <div className="w-full md:w-60">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-800 focus:outline-emerald-600 focus:ring-1 focus:ring-emerald-600 bg-white"
            >
              <option value="ALL">Semua Kategori</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-xs font-semibold text-slate-400 mr-2">
            Status:
          </span>
          {[
            { key: "ALL", label: "Semua Status" },
            { key: "PUBLISHED", label: "Dipublikasikan" },
            { key: "DRAFT", label: "Draf" },
            { key: "ARCHIVED", label: "Diarsipkan" },
          ].map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPagination((p) => ({ ...p, page: 1 }));
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── Trips Table Section ─────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          /* Loading State */
          <div className="p-12 text-center space-y-3">
            <div className="w-8 h-8 mx-auto border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold text-slate-500">
              Memuat data paket wisata...
            </p>
          </div>
        ) : error ? (
          /* Error State */
          <div className="p-12 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-full bg-red-100 text-red-600 flex items-center justify-center font-bold">
              !
            </div>
            <p className="text-sm font-semibold text-slate-900">
              Gagal Mengambil Data
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">{error}</p>
            <button
              type="button"
              onClick={fetchTrips}
              className="mt-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        ) : trips.length === 0 ? (
          /* Empty State */
          <div className="p-12 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <svg
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
                />
              </svg>
            </div>
            <div>
              <p className="text-base font-bold text-slate-900">
                Tidak ada paket wisata ditemukan
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                {search || statusFilter !== "ALL" || categoryFilter !== "ALL"
                  ? "Coba ubah kata kunci pencarian atau sesuaikan filter status dan kategori."
                  : "Mulai kelola paket wisata Banyuwangi dengan membuat paket baru."}
              </p>
            </div>
            {(search || statusFilter !== "ALL" || categoryFilter !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                  setCategoryFilter("ALL");
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Reset Semua Filter
              </button>
            )}
          </div>
        ) : (
          /* Table Content */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs md:text-sm">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                  <th className="py-3.5 px-4 md:px-6">Paket Wisata</th>
                  <th className="py-3.5 px-4">Kategori & Durasi</th>
                  <th className="py-3.5 px-4">Harga Mulai</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Dibuat</th>
                  <th className="py-3.5 px-4 md:px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trips.map((trip) => {
                  const startingPriceLabel = getStartingPrice(trip);

                  return (
                    <tr
                      key={trip.id}
                      className="hover:bg-slate-50/60 transition-colors"
                    >
                      {/* Paket Wisata Column */}
                      <td className="py-4 px-4 md:px-6 align-top">
                        <div className="flex items-start gap-3">
                          <div className="relative w-14 h-14 md:w-16 md:h-16 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={trip.coverImage}
                              alt={trip.title}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src =
                                  "https://placehold.co/100x100?text=Trip";
                              }}
                            />
                            {trip.isFeatured && (
                              <span
                                className="absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                                title="Paket Unggulan"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-xs md:text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                              {trip.title}
                            </h3>
                            {trip.tagline && (
                              <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                                {trip.tagline}
                              </p>
                            )}
                            <div className="flex items-center gap-2 mt-1.5 font-mono text-[10px] text-slate-400">
                              <span>/{trip.slug}</span>
                              <span className="text-slate-300">•</span>
                              <button
                                type="button"
                                onClick={() => handleManageTiers(trip)}
                                className="inline-flex items-center gap-1 text-slate-600 hover:text-emerald-700 hover:underline cursor-pointer font-medium"
                                title="Kelola variasi paket (tiers)"
                              >
                                <span>{trip._count.packageTiers} Tier</span>
                                <span className="text-[9px] font-sans font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1 py-0.2 rounded">
                                  Atur
                                </span>
                              </button>
                              <span className="text-slate-300">•</span>
                              <button
                                type="button"
                                onClick={() => handleManageSchedules(trip)}
                                className="inline-flex items-center gap-1 text-slate-600 hover:text-teal-700 hover:underline cursor-pointer font-medium"
                                title="Kelola jadwal keberangkatan & kuota"
                              >
                                <span>{trip._count.schedules} Jadwal</span>
                                <span className="text-[9px] font-sans font-bold text-teal-700 bg-teal-50 border border-teal-200 px-1 py-0.2 rounded">
                                  Atur
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Kategori & Durasi */}
                      <td className="py-4 px-4 align-top whitespace-nowrap">
                        <span className="inline-block px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100 mb-1">
                          {trip.category}
                        </span>
                        <p className="text-xs text-slate-600 font-medium">
                          {trip.durationLabel}
                        </p>
                      </td>

                      {/* Harga Mulai */}
                      <td className="py-4 px-4 align-top whitespace-nowrap">
                        <span className="font-bold text-slate-900 text-xs md:text-sm">
                          {startingPriceLabel}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4 align-top whitespace-nowrap">
                        {trip.status === "PUBLISHED" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            Dipublikasikan
                          </span>
                        )}
                        {trip.status === "DRAFT" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                            Draf
                          </span>
                        )}
                        {trip.status === "ARCHIVED" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            Diarsipkan
                          </span>
                        )}
                      </td>

                      {/* Tanggal Pembuatan */}
                      <td className="py-4 px-4 align-top whitespace-nowrap text-xs text-slate-500">
                        {formatDate(trip.createdAt)}
                      </td>

                      {/* Aksi */}
                      <td className="py-4 px-4 md:px-6 align-top whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Lihat Paket (Publik) */}
                          <Link
                            href={`/trips/${trip.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition"
                            title="Lihat halaman paket di tab baru"
                          >
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
                              />
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
                              />
                            </svg>
                          </Link>

                          {/* Kelola Variasi Paket */}
                          <button
                            type="button"
                            onClick={() => handleManageTiers(trip)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer"
                            title="Kelola variasi paket (tiers)"
                          >
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M6.429 9.75 2.25 12l4.179 2.25m0-4.5 5.571 3 5.571-3m-11.142 0L2.25 7.5 12 2.25l9.75 5.25-4.179 2.25m0 0L21.75 12l-4.179 2.25m0 0 4.179 2.25L12 21.75 2.25 16.5l4.179-2.25m11.142 0-5.571 3-5.571-3"
                              />
                            </svg>
                          </button>

                          {/* Kelola Jadwal Keberangkatan */}
                          <button
                            type="button"
                            onClick={() => handleManageSchedules(trip)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition cursor-pointer"
                            title="Kelola jadwal keberangkatan & kuota"
                          >
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5"
                              />
                            </svg>
                          </button>

                          {/* Edit Paket */}
                          <button
                            type="button"
                            onClick={() => handleEditClick(trip)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition cursor-pointer"
                            title="Edit paket wisata"
                          >
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10"
                              />
                            </svg>
                          </button>

                          {/* Arsipkan / Hapus */}
                          {trip.status !== "ARCHIVED" && (
                            <button
                              type="button"
                              onClick={() => handleDeleteClick(trip)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer"
                              title="Arsipkan paket wisata"
                            >
                              <svg
                                className="w-4 h-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0-3-3m3 3 3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z"
                                />
                              </svg>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ─── Pagination Footer ────────────────────────────────────────── */}
        {!loading && pagination.totalPages > 1 && (
          <div className="p-4 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between text-xs text-slate-600">
            <p>
              Menampilkan Halaman <span className="font-bold">{pagination.page}</span> dari{" "}
              <span className="font-bold">{pagination.totalPages}</span> (Total{" "}
              {pagination.total} paket)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() =>
                  setPagination((p) => ({ ...p, page: Math.max(1, p.page - 1) }))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() =>
                  setPagination((p) => ({
                    ...p,
                    page: Math.min(p.totalPages, p.page + 1),
                  }))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── Modals ──────────────────────────────────────────────────────── */}
      <TripFormModal
        isOpen={isFormOpen}
        initialData={selectedTrip}
        onClose={() => setIsFormOpen(false)}
        onSuccess={() => {
          fetchTrips();
          setNotification({
            type: "success",
            message: selectedTrip
              ? "Paket wisata berhasil diperbarui!"
              : "Paket wisata baru berhasil ditambahkan!",
          });
        }}
      />

      <TripDeleteModal
        isOpen={isDeleteOpen}
        trip={deletingTrip}
        onClose={() => setIsDeleteOpen(false)}
        onSuccess={() => {
          fetchTrips();
          setNotification({
            type: "success",
            message: "Paket wisata berhasil diarsipkan.",
          });
        }}
      />

      <TripTiersModal
        isOpen={isTiersOpen}
        trip={selectedTripForTiers}
        onClose={() => {
          setIsTiersOpen(false);
          setSelectedTripForTiers(null);
        }}
        onUpdated={() => {
          fetchTrips();
        }}
      />

      <TripSchedulesModal
        isOpen={isSchedulesOpen}
        trip={selectedTripForSchedules}
        onClose={() => {
          setIsSchedulesOpen(false);
          setSelectedTripForSchedules(null);
        }}
        onUpdated={() => {
          fetchTrips();
        }}
      />
    </div>
  );
}
