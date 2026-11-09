"use client";

import { useState, useEffect, useCallback } from "react";

export interface TripTierItem {
  id: string;
  tripId: string;
  name: string;
  description: string | null;
  pricingType: "PER_PERSON" | "PER_GROUP";
  basePrice: string | number;
  minParticipants: number;
  maxParticipants: number | null;
  seatsPerUnit: number;
  facilities: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    bookingItems: number;
    schedulePackages: number;
  };
}

interface TripTiersModalProps {
  isOpen: boolean;
  trip: {
    id: string;
    title: string;
    slug: string;
    category?: string;
    durationLabel?: string;
  } | null;
  onClose: () => void;
  onUpdated: () => void;
}

interface TierFormData {
  id?: string;
  name: string;
  description: string;
  pricingType: "PER_PERSON" | "PER_GROUP";
  basePrice: string;
  minParticipants: string;
  maxParticipants: string;
  seatsPerUnit: string;
  facilities: string[];
  sortOrder: string;
  isActive: boolean;
}

const COMMON_FACILITIES = [
  "Transportasi AC",
  "Driver & BBM",
  "Jeep 4x4",
  "Guide Berlisensi",
  "Tiket Masuk Wisata",
  "Makan Sesuai Jadwal",
  "Snack & Air Mineral",
  "Alat Snorkeling",
  "Dokumentasi Foto",
  "Asuransi Perjalanan",
];

function formatRupiah(amount: number | string): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (isNaN(num)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function TripTiersModal({
  isOpen,
  trip,
  onClose,
  onUpdated,
}: TripTiersModalProps) {
  const [tiers, setTiers] = useState<TripTierItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // View state: 'list' or 'form'
  const [viewMode, setViewMode] = useState<"list" | "form">("list");
  const [editingTier, setEditingTier] = useState<TripTierItem | null>(null);

  // Form state
  const [formData, setFormData] = useState<TierFormData>({
    name: "",
    description: "",
    pricingType: "PER_PERSON",
    basePrice: "",
    minParticipants: "1",
    maxParticipants: "",
    seatsPerUnit: "1",
    facilities: [],
    sortOrder: "0",
    isActive: true,
  });

  const [facilityInput, setFacilityInput] = useState("");
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Quick toggle status loading
  const [togglingTierId, setTogglingTierId] = useState<string | null>(null);

  // Delete confirmation
  const [tierToDelete, setTierToDelete] = useState<TripTierItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Toast / notification
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const tripId = trip?.id;

  const fetchTiers = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    setTiers([]);
    setError(null);
    try {
      const res = await fetch(`/api/admin/trips/${tripId}/tiers`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat variasi paket.");
      }
      setTiers(data.data || []);
    } catch (err) {
      console.error("[TripTiersModal fetch error]:", err);
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memuat data."
      );
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  // Reset modal view states during render when isOpen transitions to true
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setViewMode("list");
      setEditingTier(null);
      setNotification(null);
      setDeleteError(null);
      setTierToDelete(null);
    }
  }

  useEffect(() => {
    if (isOpen && tripId) {
      let ignore = false;
      const run = async () => {
        if (!ignore) {
          await fetchTiers();
        }
      };
      void run();
      return () => {
        ignore = true;
      };
    }
  }, [isOpen, tripId, fetchTiers]);

  // Open Form for Adding
  function handleAddNew() {
    setEditingTier(null);
    setFormData({
      name: "",
      description: "",
      pricingType: "PER_PERSON",
      basePrice: "",
      minParticipants: "1",
      maxParticipants: "",
      seatsPerUnit: "1",
      facilities: [],
      sortOrder: String(tiers.length * 10),
      isActive: true,
    });
    setFacilityInput("");
    setFormError(null);
    setFieldErrors({});
    setViewMode("form");
  }

  // Open Form for Editing
  function handleEditTier(tier: TripTierItem) {
    setEditingTier(tier);
    setFormData({
      id: tier.id,
      name: tier.name,
      description: tier.description || "",
      pricingType: tier.pricingType,
      basePrice: String(tier.basePrice),
      minParticipants: String(tier.minParticipants ?? 1),
      maxParticipants: tier.maxParticipants !== null ? String(tier.maxParticipants) : "",
      seatsPerUnit: String(tier.seatsPerUnit ?? 1),
      facilities: Array.isArray(tier.facilities) ? [...tier.facilities] : [],
      sortOrder: String(tier.sortOrder ?? 0),
      isActive: tier.isActive,
    });
    setFacilityInput("");
    setFormError(null);
    setFieldErrors({});
    setViewMode("form");
  }

  // Add Facility Tag
  function handleAddFacility(tag?: string) {
    const val = (tag ?? facilityInput).trim();
    if (!val) return;
    if (!formData.facilities.includes(val)) {
      setFormData((prev) => ({
        ...prev,
        facilities: [...prev.facilities, val],
      }));
    }
    if (!tag) setFacilityInput("");
  }

  // Remove Facility Tag
  function handleRemoveFacility(index: number) {
    setFormData((prev) => ({
      ...prev,
      facilities: prev.facilities.filter((_, i) => i !== index),
    }));
  }

  // Submit Form (Create or Update)
  async function handleSubmitTier(e: React.FormEvent) {
    e.preventDefault();
    if (!trip?.id) return;

    setFormSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const minP = parseInt(formData.minParticipants, 10) || 1;
      const maxP =
        formData.maxParticipants.trim() === ""
          ? null
          : parseInt(formData.maxParticipants, 10);

      if (maxP !== null && maxP < minP) {
        throw new Error("Jumlah maksimal peserta tidak boleh lebih kecil dari minimal peserta.");
      }

      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        pricingType: formData.pricingType,
        basePrice: parseFloat(formData.basePrice) || 0,
        minParticipants: minP,
        maxParticipants: maxP,
        seatsPerUnit: parseInt(formData.seatsPerUnit, 10) || 1,
        facilities: formData.facilities,
        sortOrder: parseInt(formData.sortOrder, 10) || 0,
        isActive: formData.isActive,
      };

      const isEdit = Boolean(editingTier?.id);
      const url = isEdit
        ? `/api/admin/trips/${trip.id}/tiers/${editingTier?.id}`
        : `/api/admin/trips/${trip.id}/tiers`;
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();

      if (!res.ok) {
        if (resData.details) {
          setFieldErrors(resData.details);
        }
        throw new Error(resData.error || "Gagal menyimpan variasi paket.");
      }

      setNotification({
        type: "success",
        message: isEdit
          ? `Variasi "${payload.name}" berhasil diperbarui!`
          : `Variasi "${payload.name}" berhasil ditambahkan!`,
      });

      setViewMode("list");
      fetchTiers();
      onUpdated();
    } catch (err) {
      console.error("[TripTiersModal submit error]:", err);
      setFormError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menyimpan variasi paket."
      );
    } finally {
      setFormSubmitting(false);
    }
  }

  // Quick Toggle Active Status
  async function handleToggleActive(tier: TripTierItem) {
    if (!trip?.id || togglingTierId) return;
    setTogglingTierId(tier.id);
    try {
      const newStatus = !tier.isActive;
      const res = await fetch(`/api/admin/trips/${trip.id}/tiers/${tier.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengubah status variasi paket.");
      }
      setTiers((prev) =>
        prev.map((t) => (t.id === tier.id ? { ...t, isActive: newStatus } : t))
      );
      setNotification({
        type: "success",
        message: `Status "${tier.name}" diubah menjadi ${
          newStatus ? "Aktif" : "Nonaktif"
        }.`,
      });
      onUpdated();
    } catch (err) {
      console.error("[ToggleActive error]:", err);
      setNotification({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Gagal memperbarui status variasi paket.",
      });
    } finally {
      setTogglingTierId(null);
    }
  }

  // Confirm Delete Tier
  async function handleConfirmDelete() {
    if (!trip?.id || !tierToDelete) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(
        `/api/admin/trips/${trip.id}/tiers/${tierToDelete.id}`,
        {
          method: "DELETE",
        }
      );
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus variasi paket.");
      }

      setNotification({
        type: "success",
        message: `Variasi "${tierToDelete.name}" berhasil dihapus.`,
      });
      setTierToDelete(null);
      fetchTiers();
      onUpdated();
    } catch (err) {
      console.error("[DeleteTier error]:", err);
      setDeleteError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menghapus variasi paket."
      );
    } finally {
      setDeleting(false);
    }
  }

  if (!isOpen || !trip) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trip-tiers-modal-title"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 my-8 flex flex-col max-h-[90vh]">
        {/* ─── Modal Header ─────────────────────────────────────────────── */}
        <div className="p-6 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50/70 rounded-t-2xl">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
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
                  d="M6.429 9.75 2.25 12l4.179 2.25m0-4.5 5.571 3 5.571-3m-11.142 0L2.25 7.5 12 2.25l9.75 5.25-4.179 2.25m0 0L21.75 12l-4.179 2.25m0 0 4.179 2.25L12 21.75 2.25 16.5l4.179-2.25m11.142 0-5.571 3-5.571-3"
                />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="trip-tiers-modal-title"
                  className="text-lg font-bold text-slate-900 leading-tight"
                >
                  Variasi Paket Wisata (Package Tiers)
                </h2>
                {trip.category && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                    {trip.category}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                Paket: <span className="font-semibold text-slate-800">{trip.title}</span>
                {trip.durationLabel ? ` • ${trip.durationLabel}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition cursor-pointer"
            title="Tutup Modal"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18 18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* ─── Notification Banner ──────────────────────────────────────── */}
        {notification && (
          <div
            className={`px-6 py-2.5 text-xs font-medium flex items-center justify-between border-b ${
              notification.type === "success"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-red-50 text-red-800 border-red-200"
            }`}
          >
            <div className="flex items-center gap-2">
              <span>{notification.type === "success" ? "✓" : "⚠️"}</span>
              <span>{notification.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotification(null)}
              className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* ─── Modal Body ───────────────────────────────────────────────── */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {viewMode === "list" ? (
            /* ═══════════════════════════════════════════════════════════════
               VIEW MODE: LIST TIERS
               ═══════════════════════════════════════════════════════════════ */
            <div className="space-y-4">
              {/* Action Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Daftar Variasi ({tiers.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Variasi paket menentukan pilihan harga, jenis penetapan (per orang atau rombongan), serta kapasitas kursi untuk jadwal tur.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddNew}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs hover:shadow transition cursor-pointer shrink-0"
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
                      d="M12 4.5v15m7.5-7.5h-15"
                    />
                  </svg>
                  Tambah Variasi Baru
                </button>
              </div>

              {/* Loading State */}
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3">
                  <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-medium text-slate-500">
                    Memuat variasi paket...
                  </p>
                </div>
              ) : error ? (
                /* Error State */
                <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-center space-y-2">
                  <p className="text-xs font-semibold text-red-700">
                    Gagal memuat variasi paket
                  </p>
                  <p className="text-xs text-red-600">{error}</p>
                  <button
                    type="button"
                    onClick={fetchTiers}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-red-100 text-red-800 text-xs font-semibold hover:bg-red-200 transition cursor-pointer"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : tiers.length === 0 ? (
                /* Empty State */
                <div className="py-12 px-4 text-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 space-y-3">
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
                        d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m6 4.125l2.25 2.25m0 0l2.25 2.25M12 13.875l2.25-2.25M12 13.875l-2.25 2.25M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
                      />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Belum Ada Variasi Paket
                    </h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                      Paket wisata ini belum memiliki variasi (tier). Variasi paket diperlukan sebagai acuan harga dan kuota sebelum membuat jadwal keberangkatan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddNew}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    + Buat Variasi Pertama
                  </button>
                </div>
              ) : (
                /* Tier Cards List */
                <div className="grid grid-cols-1 gap-3.5">
                  {tiers.map((tier) => {
                    const isToggling = togglingTierId === tier.id;
                    const bookingCount = tier._count?.bookingItems ?? 0;
                    const scheduleCount = tier._count?.schedulePackages ?? 0;

                    return (
                      <div
                        key={tier.id}
                        className={`rounded-2xl border p-4.5 transition-all ${
                          tier.isActive
                            ? "bg-white border-slate-200 hover:border-emerald-300 shadow-xs"
                            : "bg-slate-50/70 border-slate-200 opacity-80"
                        }`}
                      >
                        {/* Card Top Row: Name, Pricing Type, Status Badge */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center flex-wrap gap-2">
                              <h4 className="text-sm font-bold text-slate-900">
                                {tier.name}
                              </h4>

                              {/* Pricing Type Badge */}
                              {tier.pricingType === "PER_PERSON" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                                  <svg
                                    className="w-3 h-3"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
                                    />
                                  </svg>
                                  Per Orang
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  <svg
                                    className="w-3 h-3"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z"
                                    />
                                  </svg>
                                  Per Rombongan
                                </span>
                              )}

                              {/* Sort order */}
                              <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                Urutan: #{tier.sortOrder}
                              </span>
                            </div>

                            {tier.description && (
                              <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                                {tier.description}
                              </p>
                            )}
                          </div>

                          {/* Price & Status Toggle */}
                          <div className="flex sm:flex-col items-end justify-between sm:justify-start gap-2 shrink-0">
                            <div className="text-right">
                              <p className="text-xs text-slate-400 font-medium">
                                Harga Dasar:
                              </p>
                              <p className="text-base font-extrabold text-slate-900 leading-tight">
                                {formatRupiah(tier.basePrice)}
                                <span className="text-xs font-normal text-slate-500 ml-1">
                                  {tier.pricingType === "PER_PERSON" ? "/ orang" : "/ rombongan"}
                                </span>
                              </p>
                            </div>

                            {/* Active Toggle Button */}
                            <button
                              type="button"
                              disabled={isToggling}
                              onClick={() => handleToggleActive(tier)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                                tier.isActive
                                  ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                  : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                              }`}
                              title={tier.isActive ? "Klik untuk menonaktifkan" : "Klik untuk mengaktifkan"}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  tier.isActive ? "bg-emerald-600 animate-pulse" : "bg-slate-400"
                                }`}
                              />
                              {isToggling ? "Memproses..." : tier.isActive ? "Aktif" : "Nonaktif"}
                            </button>
                          </div>
                        </div>

                        {/* Rules / Specs Row */}
                        <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                          <div className="bg-slate-50/80 rounded-xl p-2.5">
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                              Min Peserta
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-0.5">
                              {tier.minParticipants} orang
                            </p>
                          </div>

                          <div className="bg-slate-50/80 rounded-xl p-2.5">
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                              Maks Peserta
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-0.5">
                              {tier.maxParticipants ? `${tier.maxParticipants} orang` : "Tanpa Batas"}
                            </p>
                          </div>

                          <div className="bg-slate-50/80 rounded-xl p-2.5">
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                              Kapasitas Kursi
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-0.5">
                              {tier.seatsPerUnit} kursi / unit
                            </p>
                          </div>

                          <div className="bg-slate-50/80 rounded-xl p-2.5">
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                              Relasi Data
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-0.5">
                              {bookingCount} booking • {scheduleCount} jadwal
                            </p>
                          </div>
                        </div>

                        {/* Facilities tags if any */}
                        {tier.facilities && tier.facilities.length > 0 && (
                          <div className="mt-3 flex items-center flex-wrap gap-1.5">
                            <span className="text-[11px] font-semibold text-slate-500 mr-1">
                              Fasilitas:
                            </span>
                            {tier.facilities.map((fac, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-100"
                              >
                                {fac}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Card Footer Actions */}
                        <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between">
                          <p className="text-[11px] text-slate-400">
                            Diperbarui: {new Date(tier.updatedAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                          </p>

                          <div className="flex items-center gap-1.5">
                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => handleEditTier(tier)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <svg
                                className="w-3.5 h-3.5 text-slate-500"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125"
                                />
                              </svg>
                              Edit
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() => {
                                setTierToDelete(tier);
                                setDeleteError(null);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-red-200 hover:border-red-300 bg-red-50/50 hover:bg-red-50 text-red-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                              title={
                                bookingCount > 0
                                  ? "Variasi ini sudah memiliki booking (tidak dapat dihapus, hanya dinonaktifkan)"
                                  : "Hapus variasi paket"
                              }
                            >
                              <svg
                                className="w-3.5 h-3.5 text-red-600"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
                                />
                              </svg>
                              Hapus
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ═══════════════════════════════════════════════════════════════
               VIEW MODE: FORM (ADD / EDIT)
               ═══════════════════════════════════════════════════════════════ */
            <form onSubmit={handleSubmitTier} className="space-y-6">
              {/* Form Navigation / Title */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                    title="Kembali ke daftar"
                  >
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
                      />
                    </svg>
                  </button>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingTier ? `Edit Variasi: ${editingTier.name}` : "Tambah Variasi Paket Baru"}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Batal
                </button>
              </div>

              {/* Form Error Banner */}
              {formError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <span className="font-bold">⚠️</span>
                  <div className="space-y-1">
                    <p className="font-semibold">{formError}</p>
                    {Object.keys(fieldErrors).length > 0 && (
                      <ul className="list-disc list-inside space-y-0.5 text-[11px] text-red-600">
                        {Object.entries(fieldErrors).map(([key, msgs]) => (
                          <li key={key}>
                            <span className="font-medium capitalize">{key}:</span> {msgs.join(", ")}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* 1. Nama & Jenis Penetapan Harga */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Nama Variasi Paket <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Paket Reguler, Paket VIP Family, Private 6 Pax"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-emerald-500 focus:border-emerald-500"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Nama variasi yang akan dipilih oleh calon pembeli saat reservasi.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Jenis Penetapan Harga (Pricing Type) <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* PER_PERSON */}
                    <label
                      className={`relative flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                        formData.pricingType === "PER_PERSON"
                          ? "border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <input
                        type="radio"
                        name="pricingType"
                        value="PER_PERSON"
                        checked={formData.pricingType === "PER_PERSON"}
                        onChange={() =>
                          setFormData((prev) => ({
                            ...prev,
                            pricingType: "PER_PERSON",
                            seatsPerUnit: prev.seatsPerUnit === "" || prev.seatsPerUnit === "0" ? "1" : prev.seatsPerUnit,
                          }))
                        }
                        className="mt-1 text-emerald-600 focus:ring-emerald-500"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900">
                            Per Orang (PER_PERSON)
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-100 text-sky-800">
                            Individu
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          Harga dasar dikalikan jumlah peserta yang mendaftar. Cocok untuk open trip atau tur per tiket.
                        </p>
                      </div>
                    </label>

                    {/* PER_GROUP */}
                    <label
                      className={`relative flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                        formData.pricingType === "PER_GROUP"
                          ? "border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <input
                        type="radio"
                        name="pricingType"
                        value="PER_GROUP"
                        checked={formData.pricingType === "PER_GROUP"}
                        onChange={() =>
                          setFormData((prev) => ({
                            ...prev,
                            pricingType: "PER_GROUP",
                          }))
                        }
                        className="mt-1 text-emerald-600 focus:ring-emerald-500"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900">
                            Per Rombongan (PER_GROUP)
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-100 text-indigo-800">
                            Paket Grup
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          Harga dasar dihitung per unit paket rombongan (misal 1 mobil/grup berisi hingga 5 orang).
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              {/* 2. Harga Dasar, Kapasitas & Ketentuan Peserta */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
                {/* Harga Dasar */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Harga Dasar (Rp) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      Rp
                    </span>
                    <input
                      type="number"
                      required
                      min="1"
                      step="1000"
                      placeholder="450000"
                      value={formData.basePrice}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          basePrice: e.target.value,
                        }))
                      }
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm font-semibold text-slate-900 focus:outline-emerald-500 bg-white"
                    />
                  </div>
                  <p className="text-[11px] text-emerald-700 font-medium mt-1">
                    {formData.basePrice ? formatRupiah(formData.basePrice) : "Masukkan nominal"}
                  </p>
                </div>

                {/* Kapasitas Kursi per Unit */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Kursi per Unit <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="1"
                    value={formData.seatsPerUnit}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        seatsPerUnit: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-emerald-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    {formData.pricingType === "PER_PERSON" ? "Umumnya 1 kursi" : "Total kursi grup"}
                  </p>
                </div>

                {/* Urutan Tampilan */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Urutan Tampilan
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={formData.sortOrder}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        sortOrder: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-emerald-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    0 = teratas
                  </p>
                </div>

                {/* Min Peserta */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Min Peserta <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="1"
                    value={formData.minParticipants}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        minParticipants: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-emerald-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Minimal orang per order
                  </p>
                </div>

                {/* Max Peserta */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Maks Peserta (Opsional)
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Tanpa batas"
                    value={formData.maxParticipants}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        maxParticipants: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-emerald-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Kosongkan jika bebas
                  </p>
                </div>

                {/* Toggle Status Aktif */}
                <div className="sm:col-span-2 flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200">
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      Status Variasi Paket
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formData.isActive
                        ? "Aktif — Tersedia untuk reservasi dan jadwal baru"
                        : "Nonaktif — Disembunyikan dari pilihan reservasi"}
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.isActive}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          isActive: e.target.checked,
                        }))
                      }
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                  </label>
                </div>
              </div>

              {/* 3. Fasilitas Khusus Variasi */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Fasilitas Khusus Variasi (Opsional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Ketik fasilitas dan tekan Enter atau tombol Tambah..."
                    value={facilityInput}
                    onChange={(e) => setFacilityInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddFacility();
                      }
                    }}
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddFacility()}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    + Tambah
                  </button>
                </div>

                {/* Preset Suggestions */}
                <div className="flex items-center flex-wrap gap-1.5 pt-1">
                  <span className="text-[11px] text-slate-400 font-medium">
                    Saran cepat:
                  </span>
                  {COMMON_FACILITIES.map((preset) => {
                    const isAdded = formData.facilities.includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={isAdded}
                        onClick={() => handleAddFacility(preset)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-medium border transition cursor-pointer ${
                          isAdded
                            ? "bg-slate-100 text-slate-400 border-slate-200 cursor-default"
                            : "bg-white text-slate-700 border-slate-300 hover:border-emerald-500 hover:text-emerald-700"
                        }`}
                      >
                        + {preset}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Facilities Pills */}
                {formData.facilities.length > 0 && (
                  <div className="flex items-center flex-wrap gap-1.5 pt-2">
                    {formData.facilities.map((fac, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200"
                      >
                        <span>{fac}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFacility(idx)}
                          className="w-3.5 h-3.5 rounded-full hover:bg-emerald-200 flex items-center justify-center text-emerald-800 cursor-pointer"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Deskripsi Singkat Variasi */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Deskripsi Singkat / Catatan Khusus (Opsional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Tambahkan informasi penting untuk variasi ini, misalnya: Khusus rombongan keluarga dengan armada Toyota Innova Reborn."
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-emerald-500"
                />
              </div>

              {/* Form Action Buttons */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs hover:shadow transition cursor-pointer disabled:opacity-50 flex items-center gap-2"
                >
                  {formSubmitting && (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  {formSubmitting
                    ? "Menyimpan..."
                    : editingTier
                    ? "Simpan Perubahan"
                    : "Tambah Variasi"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* ─── Modal Footer ─────────────────────────────────────────────── */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/70 rounded-b-2xl flex items-center justify-between text-xs text-slate-500">
          <p>
            {tiers.length} variasi paket terdaftar • {tiers.filter((t) => t.isActive).length} aktif
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>

      {/* ─── Delete Confirmation Sub-Dialog ─────────────────────────────── */}
      {tierToDelete && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
                  />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Hapus Variasi Paket?
                </h3>
                <p className="text-xs text-slate-500">Konfirmasi tindakan penghapusan</p>
              </div>
            </div>

            <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus variasi paket{" "}
              <span className="font-bold text-slate-900">&ldquo;{tierToDelete.name}&rdquo;</span>?
            </p>

            {/* If it has booking items */}
            {(tierToDelete._count?.bookingItems ?? 0) > 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
                <p className="font-bold">⚠️ Perhatian: Riwayat Pemesanan Ditemukan</p>
                <p>
                  Variasi ini sudah memiliki{" "}
                  <span className="font-bold">
                    {tierToDelete._count?.bookingItems} transaksi pemesanan
                  </span>
                  . Demi integritas data finansial dan riwayat customer, variasi ini{" "}
                  <strong>tidak dapat dihapus</strong>.
                </p>
                <p className="mt-1 text-slate-700">
                  Rekomendasi: Tutup dialog ini dan klik tombol status{" "}
                  <span className="font-semibold text-slate-900">&ldquo;Nonaktif&rdquo;</span>{" "}
                  agar tidak dapat dipesan lagi.
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Tindakan ini permanen dan akan menghapus variasi paket dari seluruh jadwal yang belum dipesan.
              </div>
            )}

            {deleteError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {deleteError}
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setTierToDelete(null);
                  setDeleteError(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              {(tierToDelete._count?.bookingItems ?? 0) === 0 && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {deleting && (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  {deleting ? "Menghapus..." : "Ya, Hapus Variasi"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

