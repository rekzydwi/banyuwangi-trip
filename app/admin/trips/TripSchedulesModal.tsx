"use client";

import { useState, useEffect, useCallback, useMemo } from "react";

export interface SchedulePackageTierItem {
  id: string;
  scheduleId: string;
  packageTierId: string;
  priceOverride: number | string | null;
  isAvailable: boolean;
  packageTier: {
    id: string;
    name: string;
    pricingType: "PER_PERSON" | "PER_GROUP";
    basePrice: number | string;
    minParticipants: number;
    maxParticipants: number | null;
    seatsPerUnit: number;
    isActive: boolean;
  };
}

export interface TripScheduleItem {
  id: string;
  tripId: string;
  departureDate: string;
  returnDate: string | null;
  maxQuota: number;
  bookedCount: number;
  heldCount: number;
  bookingCutoffAt: string;
  allowLastMinute: boolean;
  requiresApprovalIfLastMinute: boolean;
  status: "OPEN" | "CLOSED" | "CANCELLED";
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  schedulePackages: SchedulePackageTierItem[];
  _count?: {
    bookings: number;
  };
}

interface TripSchedulesModalProps {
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

interface ScheduleFormData {
  id?: string;
  departureDate: string;
  returnDate: string;
  maxQuota: string;
  bookingCutoffAt: string;
  allowLastMinute: boolean;
  requiresApprovalIfLastMinute: boolean;
  status: "OPEN" | "CLOSED" | "CANCELLED";
  notes: string;
  packages: Array<{
    packageTierId: string;
    priceOverride: string;
    isAvailable: boolean;
  }>;
}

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

function formatDateTimeID(isoString: string): string {
  try {
    return new Date(isoString).toLocaleDateString("id-ID", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
}

function formatDateTimeWIB(isoString?: string | null): string {
  if (!isoString) return "-";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(d) + " WIB"
    );
  } catch {
    return isoString;
  }
}

// Convert ISO string to HTML datetime-local input string YYYY-MM-DDTHH:MM
function toInputDateTime(isoString?: string | null): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  } catch {
    return "";
  }
}

// Menghitung input string cutoff H-2 (48 jam sebelum keberangkatan)
function calculateH2CutoffInput(depDateStr: string): string {
  if (!depDateStr) return "";
  const d = new Date(depDateStr);
  if (isNaN(d.getTime())) return "";
  const cutoff = new Date(d.getTime() - 48 * 60 * 60 * 1000);
  return toInputDateTime(cutoff.toISOString());
}

export function TripSchedulesModal({
  isOpen,
  trip,
  onClose,
  onUpdated,
}: TripSchedulesModalProps) {
  const [schedules, setSchedules] = useState<TripScheduleItem[]>([]);
  const [availableTiers, setAvailableTiers] = useState<
    Array<{
      id: string;
      name: string;
      pricingType: string;
      basePrice: number | string;
      isActive: boolean;
    }>
  >([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // View state: 'list' or 'form'
  const [viewMode, setViewMode] = useState<"list" | "form">("list");
  const [editingSchedule, setEditingSchedule] = useState<TripScheduleItem | null>(null);

  // Form state
  const [formData, setFormData] = useState<ScheduleFormData>({
    departureDate: "",
    returnDate: "",
    maxQuota: "20",
    bookingCutoffAt: "",
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
    notes: "",
    packages: [],
  });

  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Quick status changing
  const [changingStatusId, setChangingStatusId] = useState<string | null>(null);

  // Delete confirmation
  const [scheduleToDelete, setScheduleToDelete] = useState<TripScheduleItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Toast notification
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const tripId = trip?.id;

  const fetchSchedulesAndTiers = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    setError(null);
    try {
      const [schedulesRes, tiersRes] = await Promise.all([
        fetch(`/api/admin/trips/${tripId}/schedules`),
        fetch(`/api/admin/trips/${tripId}/tiers`),
      ]);

      const schedulesData = await schedulesRes.json();
      const tiersData = await tiersRes.json();

      if (!schedulesRes.ok) {
        throw new Error(schedulesData.error || "Gagal memuat jadwal trip.");
      }

      setSchedules(schedulesData.data || []);
      setAvailableTiers(tiersData.data || []);
    } catch (err) {
      console.error("[TripSchedulesModal fetch error]:", err);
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
      setEditingSchedule(null);
      setNotification(null);
      setDeleteError(null);
      setScheduleToDelete(null);
    }
  }

  useEffect(() => {
    if (isOpen && tripId) {
      let ignore = false;
      const run = async () => {
        if (!ignore) {
          await fetchSchedulesAndTiers();
        }
      };
      void run();
      return () => {
        ignore = true;
      };
    }
  }, [isOpen, tripId, fetchSchedulesAndTiers]);

  // Analisis hubungan antara tanggal keberangkatan dan cutoff reservasi (Kebijakan H-2)
  const cutoffAnalysis = useMemo(() => {
    if (!formData.departureDate || !formData.bookingCutoffAt) return null;

    const depDate = new Date(formData.departureDate);
    const cutDate = new Date(formData.bookingCutoffAt);
    const now = new Date();

    if (isNaN(depDate.getTime()) || isNaN(cutDate.getTime())) return null;

    if (cutDate.getTime() >= depDate.getTime()) {
      return {
        level: "error" as const,
        message:
          "Batas akhir reservasi (cutoff) tidak boleh sama dengan atau melewati waktu keberangkatan.",
        showSuggestOption: true,
      };
    }

    const diffHours = (depDate.getTime() - cutDate.getTime()) / (1000 * 60 * 60);
    const isExactH2 = Math.abs(diffHours - 48) < 0.05;

    if (cutDate.getTime() < now.getTime()) {
      return {
        level: "warning" as const,
        message:
          `Waktu cutoff reservasi (${diffHours.toFixed(1)} jam sebelum keberangkatan) telah terlewat. Pemesanan baru akan otomatis masuk kategori Last-Minute dan memerlukan persetujuan admin sebelum pembayaran.`,
        showSuggestOption: !isExactH2,
      };
    }

    if (!isExactH2) {
      return {
        level: "info" as const,
        message: `Cutoff saat ini disetel ${diffHours.toFixed(1)} jam sebelum keberangkatan (Standar kebijakan resmi adalah H-2 / 48 jam).`,
        showSuggestOption: true,
      };
    }

    return null;
  }, [formData.departureDate, formData.bookingCutoffAt]);

  // Menyesuaikan cutoff otomatis tepat H-2 (48 jam sebelum keberangkatan)
  function handleSuggestCutoff() {
    if (!formData.departureDate) return;
    const cutoffInput = calculateH2CutoffInput(formData.departureDate);
    if (cutoffInput) {
      setFormData((prev) => ({
        ...prev,
        bookingCutoffAt: cutoffInput,
      }));
    }
  }

  // Handle Add New Schedule
  function handleAddNew() {
    setEditingSchedule(null);

    // Default dates: 7 hari ke depan jam 06:00, cutoff tepat 48 jam sebelumnya (H-2)
    const defaultDeparture = new Date();
    defaultDeparture.setDate(defaultDeparture.getDate() + 7);
    defaultDeparture.setHours(6, 0, 0, 0);

    const defaultCutoff = new Date(defaultDeparture.getTime() - 48 * 60 * 60 * 1000);

    const initialPackages = availableTiers
      .filter((t) => t.isActive)
      .map((t) => ({
        packageTierId: t.id,
        priceOverride: "",
        isAvailable: true,
      }));

    setFormData({
      departureDate: toInputDateTime(defaultDeparture.toISOString()),
      returnDate: "",
      maxQuota: "20",
      bookingCutoffAt: toInputDateTime(defaultCutoff.toISOString()),
      allowLastMinute: true,
      requiresApprovalIfLastMinute: true,
      status: "OPEN",
      notes: "",
      packages: initialPackages,
    });

    setFormError(null);
    setFieldErrors({});
    setViewMode("form");
  }

  // Handle Edit Schedule
  function handleEdit(sch: TripScheduleItem) {
    setEditingSchedule(sch);

    const packagesMap = new Map(
      sch.schedulePackages.map((sp) => [sp.packageTierId, sp])
    );

    const mappedPackages = availableTiers.map((t) => {
      const existingSp = packagesMap.get(t.id);
      return {
        packageTierId: t.id,
        priceOverride: existingSp?.priceOverride ? String(existingSp.priceOverride) : "",
        isAvailable: existingSp ? existingSp.isAvailable : true,
      };
    });

    setFormData({
      id: sch.id,
      departureDate: toInputDateTime(sch.departureDate),
      returnDate: toInputDateTime(sch.returnDate),
      maxQuota: String(sch.maxQuota),
      bookingCutoffAt: toInputDateTime(sch.bookingCutoffAt),
      allowLastMinute: sch.allowLastMinute,
      requiresApprovalIfLastMinute: sch.requiresApprovalIfLastMinute,
      status: sch.status,
      notes: sch.notes || "",
      packages: mappedPackages,
    });

    setFormError(null);
    setFieldErrors({});
    setViewMode("form");
  }

  // Handle Submit Schedule Form (Create / Update)
  async function handleSubmitSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!trip?.id) return;

    setFormSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const depDate = new Date(formData.departureDate);
      const cutoffDate = new Date(formData.bookingCutoffAt);

      if (cutoffDate >= depDate) {
        throw new Error(
          "Batas akhir reservasi (cutoff) harus sebelum waktu keberangkatan."
        );
      }

      const trimmedReturnDate = formData.returnDate.trim();
      if (trimmedReturnDate) {
        const retDate = new Date(trimmedReturnDate);
        if (retDate < depDate) {
          throw new Error(
            "Waktu kepulangan harus setelah atau sama dengan waktu keberangkatan."
          );
        }
      }

      const trimmedNotes = formData.notes.trim();

      const payload = {
        departureDate: depDate.toISOString(),
        returnDate: trimmedReturnDate ? new Date(trimmedReturnDate).toISOString() : null,
        maxQuota: parseInt(formData.maxQuota, 10) || 1,
        bookingCutoffAt: cutoffDate.toISOString(),
        allowLastMinute: formData.allowLastMinute,
        requiresApprovalIfLastMinute: formData.requiresApprovalIfLastMinute,
        status: formData.status,
        notes: trimmedNotes ? trimmedNotes : null,
        packages: formData.packages.map((p) => ({
          packageTierId: p.packageTierId,
          priceOverride:
            p.priceOverride.trim() && !isNaN(parseFloat(p.priceOverride))
              ? parseFloat(p.priceOverride)
              : undefined,
          isAvailable: p.isAvailable,
        })),
      };

      const isEdit = Boolean(editingSchedule?.id);
      const url = isEdit
        ? `/api/admin/trips/${trip.id}/schedules/${editingSchedule?.id}`
        : `/api/admin/trips/${trip.id}/schedules`;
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
        throw new Error(resData.error || "Gagal menyimpan jadwal trip.");
      }

      setNotification({
        type: "success",
        message: isEdit
          ? "Jadwal keberangkatan berhasil diperbarui!"
          : "Jadwal keberangkatan baru berhasil dibuka!",
      });

      setViewMode("list");
      fetchSchedulesAndTiers();
      onUpdated();
    } catch (err) {
      console.error("[TripSchedulesModal submit error]:", err);
      setFormError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menyimpan jadwal."
      );
    } finally {
      setFormSubmitting(false);
    }
  }

  // Quick Change Status (OPEN / CLOSED / CANCELLED)
  async function handleQuickStatusChange(
    sch: TripScheduleItem,
    newStatus: "OPEN" | "CLOSED" | "CANCELLED"
  ) {
    if (!trip?.id || changingStatusId) return;
    setChangingStatusId(sch.id);

    try {
      const res = await fetch(`/api/admin/trips/${trip.id}/schedules/${sch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengubah status jadwal.");
      }

      setSchedules((prev) =>
        prev.map((s) => (s.id === sch.id ? { ...s, status: newStatus } : s))
      );

      setNotification({
        type: "success",
        message: `Status jadwal diubah menjadi ${newStatus}.`,
      });
      onUpdated();
    } catch (err) {
      console.error("[QuickStatusChange error]:", err);
      setNotification({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Gagal memperbarui status jadwal.",
      });
    } finally {
      setChangingStatusId(null);
    }
  }

  // Confirm Delete Schedule
  async function handleConfirmDelete() {
    if (!trip?.id || !scheduleToDelete) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(
        `/api/admin/trips/${trip.id}/schedules/${scheduleToDelete.id}`,
        {
          method: "DELETE",
        }
      );
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus jadwal keberangkatan.");
      }

      setNotification({
        type: "success",
        message: "Jadwal keberangkatan berhasil dihapus.",
      });
      setScheduleToDelete(null);
      fetchSchedulesAndTiers();
      onUpdated();
    } catch (err) {
      console.error("[DeleteSchedule error]:", err);
      setDeleteError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menghapus jadwal."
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
      aria-labelledby="trip-schedules-modal-title"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 my-8 flex flex-col max-h-[90vh]">
        {/* ─── Modal Header ─────────────────────────────────────────────── */}
        <div className="p-6 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50/70 rounded-t-2xl">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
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
                  d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5"
                />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="trip-schedules-modal-title"
                  className="text-lg font-bold text-slate-900 leading-tight"
                >
                  Kelola Jadwal & Kuota Keberangkatan
                </h2>
                {trip.category && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-100">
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
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* ─── Notification Banner ──────────────────────────────────────── */}
        {notification && (
          <div
            className={`px-6 py-2.5 text-xs font-medium flex items-center justify-between border-b ${
              notification.type === "success"
                ? "bg-sky-50 text-sky-800 border-sky-200"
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
               VIEW MODE: LIST SCHEDULES
               ═══════════════════════════════════════════════════════════════ */
            <div className="space-y-4">
              {/* Action Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Daftar Jadwal Keberangkatan ({schedules.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tentukan tanggal keberangkatan, batas kuota peserta, waktu batas akhir reservasi (cutoff), serta izin pemesanan mendadak.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddNew}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs hover:shadow transition cursor-pointer shrink-0"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                  Buka Jadwal Baru
                </button>
              </div>

              {/* Notice if no active tiers */}
              {availableTiers.filter((t) => t.isActive).length === 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <p className="font-semibold">⚠️ Belum Ada Variasi Paket (Tier) Aktif</p>
                  <p className="mt-0.5">
                    Paket wisata ini belum memiliki variasi harga tier yang aktif. Harap buat atau aktifkan variasi paket terlebih dahulu agar jadwal dapat dibuka.
                  </p>
                </div>
              )}

              {/* Loading State */}
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3">
                  <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-medium text-slate-500">
                    Memuat jadwal keberangkatan...
                  </p>
                </div>
              ) : error ? (
                /* Error State */
                <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-center space-y-2">
                  <p className="text-xs font-semibold text-red-700">
                    Gagal memuat jadwal keberangkatan
                  </p>
                  <p className="text-xs text-red-600">{error}</p>
                  <button
                    type="button"
                    onClick={fetchSchedulesAndTiers}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-red-100 text-red-800 text-xs font-semibold hover:bg-red-200 transition cursor-pointer"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : schedules.length === 0 ? (
                /* Empty State */
                <div className="py-12 px-4 text-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center">
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5" />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Belum Ada Jadwal Keberangkatan
                    </h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                      Buka tanggal keberangkatan agar calon pembeli dapat memilih tanggal tur dan melakukan reservasi tiket wisata.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={availableTiers.filter((t) => t.isActive).length === 0}
                    onClick={handleAddNew}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
                  >
                    + Buka Jadwal Pertama
                  </button>
                </div>
              ) : (
                /* Schedule Cards List */
                <div className="grid grid-cols-1 gap-3.5">
                  {schedules.map((sch) => {
                    const availableSeats = Math.max(0, sch.maxQuota - (sch.bookedCount + sch.heldCount));
                    const isPassed = new Date(sch.departureDate) < new Date();
                    const isChanging = changingStatusId === sch.id;
                    const bookingCount = sch._count?.bookings ?? 0;

                    return (
                      <div
                        key={sch.id}
                        className={`rounded-2xl border p-4.5 transition-all ${
                          sch.status === "OPEN"
                            ? "bg-white border-slate-200 hover:border-teal-300 shadow-xs"
                            : sch.status === "CLOSED"
                            ? "bg-slate-50/80 border-slate-200 opacity-80"
                            : "bg-red-50/30 border-red-200 opacity-75"
                        }`}
                      >
                        {/* Top Row: Date, Status, Quick Actions */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center flex-wrap gap-2">
                              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <span>📅 {formatDateTimeID(sch.departureDate)}</span>
                                {sch.returnDate && (
                                  <span className="text-xs font-normal text-slate-500">
                                    s/d {formatDateTimeID(sch.returnDate)}
                                  </span>
                                )}
                              </h4>

                              {/* Status Badge */}
                              {sch.status === "OPEN" && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                                  DIBUKA (OPEN)
                                </span>
                              )}
                              {sch.status === "CLOSED" && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
                                  DITUTUP (CLOSED)
                                </span>
                              )}
                              {sch.status === "CANCELLED" && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-200">
                                  DIBATALKAN
                                </span>
                              )}

                              {isPassed && (
                                <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                                  Telah Lewat
                                </span>
                              )}
                            </div>

                            {/* Cutoff & Last-minute Info */}
                            <p className="text-xs text-slate-500 flex items-center flex-wrap gap-2 mt-1">
                              <span>Cutoff: {formatDateTimeWIB(sch.bookingCutoffAt)} (H-2)</span>
                              <span>•</span>
                              <span>
                                Last-Minute:{" "}
                                <strong className={sch.allowLastMinute ? "text-sky-600" : "text-slate-600"}>
                                  {sch.allowLastMinute
                                    ? sch.requiresApprovalIfLastMinute
                                      ? "Diizinkan (Perlu Review Admin)"
                                      : "Diizinkan Instan"
                                    : "Tidak Diizinkan"}
                                </strong>
                              </span>
                            </p>
                          </div>

                          {/* Quota Gauge Summary */}
                          <div className="flex sm:flex-col items-end justify-between sm:justify-start gap-1 shrink-0">
                            <div className="text-right">
                              <p className="text-xs text-slate-400 font-medium">Sisa Kuota:</p>
                              <p className="text-base font-extrabold text-slate-900 leading-tight">
                                <span className={availableSeats > 0 ? "text-sky-600" : "text-red-600"}>
                                  {availableSeats}
                                </span>
                                <span className="text-xs font-normal text-slate-400"> / {sch.maxQuota} kursi</span>
                              </p>
                            </div>

                            {/* Status Quick Select */}
                            <div className="flex items-center gap-1">
                              {sch.status !== "OPEN" && (
                                <button
                                  type="button"
                                  disabled={isChanging}
                                  onClick={() => handleQuickStatusChange(sch, "OPEN")}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition cursor-pointer"
                                >
                                  Buka
                                </button>
                              )}
                              {sch.status !== "CLOSED" && (
                                <button
                                  type="button"
                                  disabled={isChanging}
                                  onClick={() => handleQuickStatusChange(sch, "CLOSED")}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition cursor-pointer"
                                >
                                  Tutup
                                </button>
                              )}
                              {sch.status !== "CANCELLED" && (
                                <button
                                  type="button"
                                  disabled={isChanging}
                                  onClick={() => handleQuickStatusChange(sch, "CANCELLED")}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition cursor-pointer"
                                >
                                  Batal
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Quota Breakdown Matrix */}
                        <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                          <div className="bg-slate-50/80 rounded-xl p-2.5">
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                              Kuota Maksimal
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-0.5">
                              {sch.maxQuota} kursi
                            </p>
                          </div>
                          <div className="bg-slate-50/80 rounded-xl p-2.5">
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                              Terpesan (Booked)
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-0.5">
                              {sch.bookedCount} kursi
                            </p>
                          </div>
                          <div className="bg-slate-50/80 rounded-xl p-2.5">
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                              Tertahan (Held)
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-0.5">
                              {sch.heldCount} kursi
                            </p>
                          </div>
                          <div className="bg-slate-50/80 rounded-xl p-2.5">
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                              Transaksi Booking
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-0.5">
                              {bookingCount} pesanan
                            </p>
                          </div>
                        </div>

                        {/* Package Overrides Pills */}
                        {sch.schedulePackages && sch.schedulePackages.length > 0 && (
                          <div className="mt-3 flex items-center flex-wrap gap-1.5 text-xs">
                            <span className="text-[11px] font-semibold text-slate-500 mr-1">
                              Variasi Paket:
                            </span>
                            {sch.schedulePackages.map((sp) => (
                              <span
                                key={sp.id}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-medium border flex items-center gap-1 ${
                                  sp.isAvailable
                                    ? "bg-teal-50 text-teal-800 border-teal-200"
                                    : "bg-slate-100 text-slate-400 border-slate-200 line-through"
                                }`}
                              >
                                <span>{sp.packageTier.name}</span>
                                {sp.priceOverride && (
                                  <span className="font-bold text-teal-900">
                                    ({formatRupiah(sp.priceOverride)})
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}

                        {sch.notes && (
                          <p className="mt-2 text-xs text-slate-500 italic">
                            Catatan: {sch.notes}
                          </p>
                        )}

                        {/* Card Footer Actions */}
                        <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between">
                          <p className="text-[11px] text-slate-400">
                            Dibuat: {new Date(sch.createdAt).toLocaleDateString("id-ID")}
                          </p>

                          <div className="flex items-center gap-1.5">
                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => handleEdit(sch)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125" />
                              </svg>
                              Edit
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() => {
                                setScheduleToDelete(sch);
                                setDeleteError(null);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-red-200 hover:border-red-300 bg-red-50/50 hover:bg-red-50 text-red-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                              title={bookingCount > 0 ? "Jadwal memiliki riwayat booking" : "Hapus jadwal"}
                            >
                              <svg className="w-3.5 h-3.5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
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
               VIEW MODE: FORM (ADD / EDIT SCHEDULE)
               ═══════════════════════════════════════════════════════════════ */
            <form onSubmit={handleSubmitSchedule} className="space-y-6">
              {/* Form Navigation / Title */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
                    </svg>
                  </button>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingSchedule ? "Edit Jadwal Keberangkatan" : "Buka Jadwal Keberangkatan Baru"}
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

              {/* Error Banner */}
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

              {/* Kebijakan Cutoff H-2 Banner */}
              <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-xl text-xs text-teal-900 flex items-start gap-2.5">
                <span className="text-base leading-none">ℹ️</span>
                <div className="space-y-0.5">
                  <p className="font-bold text-teal-950">Kebijakan Pemesanan H-2 Trip Banyuwangi</p>
                  <p className="text-[11px] text-teal-800 leading-relaxed">
                    Cutoff reservasi reguler diatur <strong>48 jam sebelum keberangkatan (H-2)</strong>. Saat tanggal keberangkatan dipilih, sistem otomatis menghitung cutoff H-2. Mulai H-2, booking tetap dibuka (Last-Minute) namun wajib menunggu persetujuan admin sebelum pembayaran.
                  </p>
                </div>
              </div>

              {/* 1. Tanggal Keberangkatan, Kepulangan & Cutoff */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Tanggal & Jam Keberangkatan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.departureDate}
                    onChange={(e) => {
                      const newDep = e.target.value;
                      const autoCutoff = calculateH2CutoffInput(newDep);
                      setFormData((prev) => ({
                        ...prev,
                        departureDate: newDep,
                        ...(autoCutoff ? { bookingCutoffAt: autoCutoff } : {}),
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-teal-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Waktu trip dimulai</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Tanggal & Jam Kepulangan (Opsional)
                  </label>
                  <input
                    type="datetime-local"
                    value={formData.returnDate}
                    onChange={(e) => setFormData((prev) => ({ ...prev, returnDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-teal-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Estimasi tiba kembali</p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-800">
                      Batas Akhir Reservasi (Cutoff) <span className="text-red-500">*</span>
                    </label>
                    {formData.departureDate && (
                      <button
                        type="button"
                        onClick={handleSuggestCutoff}
                        className="text-[10px] text-teal-600 hover:text-teal-700 font-semibold cursor-pointer underline"
                        title="Reset ke tepat 48 jam sebelum keberangkatan"
                      >
                        Reset H-2
                      </button>
                    )}
                  </div>
                  <input
                    type="datetime-local"
                    required
                    value={formData.bookingCutoffAt}
                    onChange={(e) => setFormData((prev) => ({ ...prev, bookingCutoffAt: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-teal-500 bg-white"
                  />
                  <p className="text-[10px] text-teal-700 font-medium mt-1">
                    {formData.bookingCutoffAt
                      ? `WIB: ${formatDateTimeWIB(formData.bookingCutoffAt)}`
                      : "Otomatis 48 jam sebelum keberangkatan"}
                  </p>
                </div>
              </div>

              {/* Alert Peringatan / Error Cutoff & Departure Validation */}
              {cutoffAnalysis && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                    cutoffAnalysis.level === "error"
                      ? "bg-red-50 border-red-200 text-red-800"
                      : "bg-amber-50 border-amber-300 text-amber-900"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="text-base leading-none">
                      {cutoffAnalysis.level === "error" ? "⛔" : "⚠️"}
                    </span>
                    <p className="font-medium leading-relaxed">
                      {cutoffAnalysis.message}
                    </p>
                  </div>

                  {cutoffAnalysis.showSuggestOption && (
                    <button
                      type="button"
                      onClick={handleSuggestCutoff}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold shadow-2xs transition cursor-pointer"
                    >
                      💡 Sesuaikan Cutoff Otomatis
                    </button>
                  )}
                </div>
              )}

              {/* 2. Kuota Maksimal & Status Jadwal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Kuota Kursi Maksimal <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="20"
                    value={formData.maxQuota}
                    onChange={(e) => setFormData((prev) => ({ ...prev, maxQuota: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-teal-500"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Total kapasitas kursi yang tersedia untuk seluruh variasi pada tanggal ini.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Status Jadwal <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        status: e.target.value as "OPEN" | "CLOSED" | "CANCELLED",
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-teal-500 bg-white"
                  >
                    <option value="OPEN">DIBUKA (OPEN) — Menerima Reservasi Publik</option>
                    <option value="CLOSED">DITUTUP (CLOSED) — Kuota Penuh / Waktu Habis</option>
                    <option value="CANCELLED">DIBATALKAN (CANCELLED) — Operasional Dibatalkan</option>
                  </select>
                </div>
              </div>

              {/* 3. Aturan Booking Mendadak (Last-Minute Booking) */}
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Izinkan Pemesanan Mendadak (Last-Minute Booking)?
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Memungkinkan calon pembeli memesan meskipun batas waktu cutoff reservasi telah lewat.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.allowLastMinute}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          allowLastMinute: e.target.checked,
                        }))
                      }
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600" />
                  </label>
                </div>

                {formData.allowLastMinute && (
                  <div className="pt-3 border-t border-slate-200/60 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        Memerlukan Persetujuan Manual Admin?
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Pesanan mendadak akan masuk status &ldquo;Menunggu Review&rdquo; sebelum tiket disetujui.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.requiresApprovalIfLastMinute}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            requiresApprovalIfLastMinute: e.target.checked,
                          }))
                        }
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600" />
                    </label>
                  </div>
                )}
              </div>

              {/* 4. Variasi Paket & Penyesuaian Harga Khusus (Price Override) */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold text-slate-800">
                  Variasi Paket & Penyesuaian Harga Khusus Jadwal Ini
                </h4>
                <p className="text-[11px] text-slate-500">
                  Secara default, harga mengikuti harga dasar variasi. Anda dapat memberikan harga khusus (misal saat peak season/weekend) atau menonaktifkan variasi tertentu pada tanggal ini.
                </p>

                <div className="space-y-2">
                  {formData.packages.map((pkg, idx) => {
                    const tierObj = availableTiers.find((t) => t.id === pkg.packageTierId);
                    if (!tierObj) return null;

                    return (
                      <div
                        key={pkg.packageTierId}
                        className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          pkg.isAvailable
                            ? "bg-white border-slate-200"
                            : "bg-slate-50 border-slate-200 opacity-60"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={pkg.isAvailable}
                            onChange={(e) => {
                              const updated = [...formData.packages];
                              updated[idx].isAvailable = e.target.checked;
                              setFormData((prev) => ({ ...prev, packages: updated }));
                            }}
                            className="rounded text-teal-600 focus:ring-teal-500"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-900">{tierObj.name}</p>
                            <p className="text-[10px] text-slate-400">
                              Harga Dasar: {formatRupiah(tierObj.basePrice)} (
                              {tierObj.pricingType === "PER_PERSON" ? "Per Orang" : "Per Grup"})
                            </p>
                          </div>
                        </div>

                        {pkg.isAvailable && (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-400 font-medium">
                              Harga Khusus: Rp
                            </span>
                            <input
                              type="number"
                              min="1"
                              step="1000"
                              placeholder="Ikuti harga dasar"
                              value={pkg.priceOverride}
                              onChange={(e) => {
                                const updated = [...formData.packages];
                                updated[idx].priceOverride = e.target.value;
                                setFormData((prev) => ({ ...prev, packages: updated }));
                              }}
                              className="w-36 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-teal-500"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 5. Catatan Jadwal */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Catatan Operasional Internal (Opsional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Catatan untuk pemandu atau tim operasional pada jadwal ini..."
                  value={formData.notes}
                  onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-teal-500"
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
                  className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs hover:shadow transition cursor-pointer disabled:opacity-50 flex items-center gap-2"
                >
                  {formSubmitting && (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  {formSubmitting
                    ? "Menyimpan..."
                    : editingSchedule
                    ? "Simpan Perubahan Jadwal"
                    : "Buka Jadwal Keberangkatan"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* ─── Modal Footer ─────────────────────────────────────────────── */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/70 rounded-b-2xl flex items-center justify-between text-xs text-slate-500">
          <p>
            {schedules.length} jadwal tercatat • {schedules.filter((s) => s.status === "OPEN").length} dibuka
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
      {scheduleToDelete && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Hapus Jadwal Keberangkatan?
                </h3>
                <p className="text-xs text-slate-500">Konfirmasi tindakan penghapusan</p>
              </div>
            </div>

            <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus jadwal tanggal{" "}
              <strong>{formatDateTimeID(scheduleToDelete.departureDate)}</strong>?
            </p>

            {(scheduleToDelete._count?.bookings ?? 0) > 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
                <p className="font-bold">⚠️ Perhatian: Riwayat Pemesanan Ditemukan</p>
                <p>
                  Jadwal ini sudah memiliki{" "}
                  <strong>{scheduleToDelete._count?.bookings} transaksi pemesanan</strong>. Jadwal ini{" "}
                  <strong>tidak dapat dihapus</strong> demi menjaga keutuhan data pelanggan.
                </p>
                <p className="mt-1 text-slate-700">
                  Rekomendasi: Tutup dialog ini dan ubah status jadwal menjadi{" "}
                  <span className="font-semibold text-slate-900">&ldquo;Dibatalkan (CANCELLED)&rdquo;</span> atau{" "}
                  <span className="font-semibold text-slate-900">&ldquo;Ditutup (CLOSED)&rdquo;</span>.
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Tindakan ini permanen dan akan menghapus slot jadwal ini.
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
                  setScheduleToDelete(null);
                  setDeleteError(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              {(scheduleToDelete._count?.bookings ?? 0) === 0 && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {deleting && (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  {deleting ? "Menghapus..." : "Ya, Hapus Jadwal"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

