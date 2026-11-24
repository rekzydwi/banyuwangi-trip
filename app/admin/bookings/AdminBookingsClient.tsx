"use client";

import { useState, useEffect, useCallback } from "react";

interface BookingItemData {
  id: string;
  tierNameSnapshot: string;
  pricingTypeSnapshot: string;
  unitPriceSnapshot: number | string;
  quantity: number;
  seatCount: number;
  subtotal: number | string;
}

interface AdminBookingRecord {
  id: string;
  orderNumber: string;
  buyerId: string;
  tripId: string;
  scheduleId: string;
  tripTitleSnapshot: string;
  departureDateSnapshot: string;
  returnDateSnapshot: string | null;
  meetingPointSnapshot: string;
  cancellationPolicySnapshot: string | null;
  termsSnapshot: string | null;
  totalParticipants: number;
  totalSeats: number;
  subtotalAmount: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  paidAmount: number | string;
  status: "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REJECTED";
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "PAID" | "REFUNDED";
  approvalStatus: "NOT_REQUIRED" | "PENDING" | "APPROVED" | "REJECTED";
  isLastMinute: boolean;
  approvalExpiresAt: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  seatsHeld: number;
  reservationExpiresAt: string | null;
  isDeposit: boolean;
  depositAmount: number | string;
  settlementDueDate: string | null;
  settlementAllowed?: boolean;
  settlementActivatedAt?: string | null;
  settlementActivatedById?: string | null;
  settlementActivatedBy?: {
    id: string;
    name: string;
    email: string;
  } | null;
  settlementDeadline?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  specialRequests: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  trip?: {
    id: string;
    title: string;
    slug: string;
    category: string;
  } | null;
  schedule?: {
    id: string;
    departureDate: string;
    returnDate: string | null;
    status: string;
  } | null;
  buyer?: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  } | null;
  items: BookingItemData[];
  payments?: Array<{
    id: string;
    purpose: string;
    amount: number | string;
    status: string;
    paymentMethod: string | null;
    midtransOrderId: string;
    vaNumber?: string | null;
    bank?: string | null;
    paidAt?: string | null;
    createdAt: string;
  }>;
}

interface PaginationMeta {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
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

function formatDateTimeID(isoString?: string | null): string {
  if (!isoString) return "-";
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

export function AdminBookingsClient() {
  const [bookings, setBookings] = useState<AdminBookingRecord[]>([]);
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
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [approvalFilter, setApprovalFilter] = useState("ALL");

  // Notifications
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Detail Modal
  const [selectedBooking, setSelectedBooking] = useState<AdminBookingRecord | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Review (Approval/Rejection) Action State
  const [reviewing, setReviewing] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Settlement Activation State
  const [settlementSubmitting, setSettlementSubmitting] = useState(false);
  const [settlementError, setSettlementError] = useState<string | null>(null);
  const [showDeadlineInput, setShowDeadlineInput] = useState(false);
  const [customDeadline, setCustomDeadline] = useState("");

  // Debounce Search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPagination((p) => ({ ...p, page: 1 }));
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Fetch Bookings
  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.append("status", statusFilter);
      if (approvalFilter !== "ALL") params.append("approvalStatus", approvalFilter);
      if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());
      params.append("page", pagination.page.toString());
      params.append("perPage", "20");

      const res = await fetch(`/api/admin/trips/bookings?${params.toString()}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data pemesanan.");
      }

      setBookings(data.data || []);
      setPagination(
        data.pagination || {
          page: 1,
          perPage: 20,
          total: data.data?.length || 0,
          totalPages: 1,
        }
      );
    } catch (err) {
      console.error("[AdminBookingsClient error]:", err);
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memuat data."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, approvalFilter, debouncedSearch, pagination.page]);

  useEffect(() => {
    let ignore = false;
    const run = async () => {
      if (!ignore) {
        await fetchBookings();
      }
    };
    void run();
    return () => {
      ignore = true;
    };
  }, [fetchBookings]);

  // Handle Review Last-Minute Booking (Approve or Reject)
  async function handleReviewDecision(decision: "APPROVE" | "REJECT") {
    if (!selectedBooking) return;

    if (decision === "REJECT" && !rejectionReason.trim()) {
      setReviewError("Harap masukkan alasan penolakan pesanan.");
      return;
    }

    setReviewing(true);
    setReviewError(null);

    try {
      const action = decision === "APPROVE" ? "APPROVED" : "REJECTED";
      const payload: { action: "APPROVED" | "REJECTED"; rejectionReason?: string } = {
        action,
        ...(action === "REJECTED" ? { rejectionReason: rejectionReason.trim() } : {}),
      };

      const res = await fetch(
        `/api/admin/trips/bookings/${selectedBooking.id}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        let errMsg = data.error || "Gagal memproses review persetujuan.";
        if (data.details && typeof data.details === "object") {
          const detailMsgs = Object.values(data.details).flat().filter(Boolean);
          if (detailMsgs.length > 0) {
            errMsg += `: ${detailMsgs.join(", ")}`;
          }
        }
        throw new Error(errMsg);
      }

      setNotification({
        type: "success",
        message:
          decision === "APPROVE"
            ? `Pesanan #${selectedBooking.orderNumber} berhasil disetujui!`
            : `Pesanan #${selectedBooking.orderNumber} telah ditolak.`,
      });

      setIsDetailOpen(false);
      setSelectedBooking(null);
      setShowRejectInput(false);
      setRejectionReason("");
      fetchBookings();
    } catch (err) {
      console.error("[handleReviewDecision error]:", err);
      setReviewError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memproses review."
      );
    } finally {
      setReviewing(false);
    }
  }

  // Handle Settlement Action (Activate / Deactivate)
  async function handleSettlementAction(action: "ACTIVATE" | "DEACTIVATE") {
    if (!selectedBooking) return;

    setSettlementSubmitting(true);
    setSettlementError(null);

    try {
      const payload: { action: "ACTIVATE" | "DEACTIVATE"; deadline?: string } = {
        action,
      };

      if (action === "ACTIVATE") {
        if (!customDeadline) {
          throw new Error("Batas waktu pelunasan (deadline) wajib diisi.");
        }
        payload.deadline = new Date(customDeadline).toISOString();
      }

      const res = await fetch(
        `/api/admin/trips/bookings/${selectedBooking.id}/settlement`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memproses pengaturan pelunasan.");
      }

      setNotification({
        type: "success",
        message: data.message || "Pengaturan pelunasan berhasil diperbarui.",
      });

      setSelectedBooking((prev) =>
        prev
          ? {
            ...prev,
            settlementAllowed: action === "ACTIVATE",
            settlementActivatedAt: action === "ACTIVATE" ? new Date().toISOString() : null,
            settlementDeadline: action === "ACTIVATE" && payload.deadline ? payload.deadline : null,
          }
          : null
      );

      setShowDeadlineInput(false);
      setCustomDeadline("");
      void fetchBookings();
    } catch (err) {
      console.error("[handleSettlementAction error]:", err);
      setSettlementError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memproses pelunasan."
      );
    } finally {
      setSettlementSubmitting(false);
    }
  }

  // Open Detail Modal
  function handleOpenDetail(booking: AdminBookingRecord) {
    setSelectedBooking(booking);
    setShowRejectInput(false);
    setRejectionReason("");
    setReviewError(null);
    setSettlementError(null);
    setShowDeadlineInput(Boolean(booking.settlementDeadline));
    setCustomDeadline(
      booking.settlementDeadline
        ? new Date(booking.settlementDeadline).toISOString().slice(0, 16)
        : ""
    );
    setIsDetailOpen(true);
  }

  // Pending Approvals Count
  const pendingApprovalsCount = bookings.filter(
    (b) => b.approvalStatus === "PENDING"
  ).length;

  return (
    <div className="space-y-6">
      {/* ─── Notification Banner ────────────────────────────────────────── */}
      {notification && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between text-xs font-semibold shadow-xs transition-all ${notification.type === "success"
            ? "bg-sky-50 text-sky-800 border border-sky-200"
            : "bg-red-50 text-red-800 border border-red-200"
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

      {/* ─── Summary Matrix Cards ───────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Total Bookings */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Pesanan
          </p>
          <p className="text-xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {pagination.total}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Semua transaksi tercatat</p>
        </div>

        {/* Pending Review / Approvals */}
        <div
          onClick={() => {
            setApprovalFilter("PENDING");
            setStatusFilter("ALL");
          }}
          className={`rounded-2xl border p-4 sm:p-5 shadow-xs transition cursor-pointer ${pendingApprovalsCount > 0
            ? "bg-amber-50/70 border-amber-300 hover:border-amber-400"
            : "bg-white border-slate-200"
            }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Perlu Review
            </p>
            {pendingApprovalsCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            )}
          </div>
          <p className="text-xl sm:text-3xl font-extrabold text-amber-900 mt-1">
            {pendingApprovalsCount}
          </p>
          <p className="text-[11px] text-amber-700 mt-0.5">Pesanan mendadak (last-minute)</p>
        </div>

        {/* Dikonfirmasi */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-sky-700">
            Dikonfirmasi
          </p>
          <p className="text-xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {bookings.filter((b) => b.status === "CONFIRMED").length}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Jadwal & kuota valid</p>
        </div>

        {/* Menunggu Pembayaran */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-sky-700">
            Menunggu Bayar
          </p>
          <p className="text-xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {bookings.filter((b) => b.status === "PENDING_PAYMENT").length}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Reservasi aktif ditahan</p>
        </div>
      </div>

      {/* ─── Filter & Search Bar ─────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              🔍
            </span>
            <input
              type="text"
              placeholder="Cari order #, nama pelanggan, email, atau telepon..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-sky-500 bg-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Status Booking */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-700 bg-white focus:outline-sky-500"
            >
              <option value="ALL">Semua Status Pesanan</option>
              <option value="PENDING_PAYMENT">Menunggu Pembayaran</option>
              <option value="CONFIRMED">Dikonfirmasi</option>
              <option value="LATE_SETTLEMENT">Terlambat Melunasi</option>
              <option value="COMPLETED">Selesai</option>
              <option value="CANCELLED">Dibatalkan</option>
              <option value="REJECTED">Ditolak</option>
            </select>

            {/* Approval Status */}
            <select
              value={approvalFilter}
              onChange={(e) => {
                setApprovalFilter(e.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-700 bg-white focus:outline-sky-500"
            >
              <option value="ALL">Semua Status Review</option>
              <option value="PENDING">Perlu Review (Pending)</option>
              <option value="APPROVED">Disetujui (Approved)</option>
              <option value="REJECTED">Ditolak (Rejected)</option>
              <option value="NOT_REQUIRED">Tanpa Review (Reguler)</option>
            </select>
          </div>
        </div>
      </div>

      {/* ─── Bookings Table ──────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-8 h-8 mx-auto border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium text-slate-500">Memuat data pesanan...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-red-600">Terjadi kesalahan</p>
            <p className="text-xs text-slate-500">{error}</p>
            <button
              type="button"
              onClick={fetchBookings}
              className="mt-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              Coba Lagi
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center text-xl">
              📋
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Tidak ada pesanan ditemukan</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                {search || statusFilter !== "ALL" || approvalFilter !== "ALL"
                  ? "Coba sesuaikan kata kunci pencarian atau filter status pesanan."
                  : "Belum ada transaksi pemesanan wisata yang masuk di sistem."}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs md:text-sm">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                  <th className="py-3.5 px-4 md:px-6">No. Pesanan & Tanggal</th>
                  <th className="py-3.5 px-4">Pelanggan</th>
                  <th className="py-3.5 px-4">Paket & Jadwal</th>
                  <th className="py-3.5 px-4">Peserta & Kursi</th>
                  <th className="py-3.5 px-4">Total Biaya</th>
                  <th className="py-3.5 px-4">Status & Review</th>
                  <th className="py-3.5 px-4 md:px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60 transition-colors">
                    {/* Order Number & Created At */}
                    <td className="py-4 px-4 md:px-6 align-top whitespace-nowrap">
                      <p className="font-mono font-bold text-slate-900 text-xs md:text-sm">
                        #{b.orderNumber}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {formatDateTimeID(b.createdAt)}
                      </p>
                    </td>

                    {/* Customer Info */}
                    <td className="py-4 px-4 align-top">
                      <p className="font-bold text-slate-900 text-xs md:text-sm">
                        {b.customerName}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono">{b.customerPhone}</p>
                      <p className="text-[11px] text-slate-400 truncate max-w-[160px]">
                        {b.customerEmail}
                      </p>
                    </td>

                    {/* Trip & Schedule */}
                    <td className="py-4 px-4 align-top">
                      <p className="font-bold text-slate-900 text-xs leading-snug line-clamp-1">
                        {b.tripTitleSnapshot}
                      </p>
                      <p className="text-[11px] text-teal-700 font-medium mt-0.5">
                        📅 {formatDateTimeID(b.departureDateSnapshot)}
                      </p>
                    </td>

                    {/* Participants & Seats */}
                    <td className="py-4 px-4 align-top whitespace-nowrap">
                      <p className="font-bold text-slate-800 text-xs">
                        {b.totalParticipants} Peserta
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {b.totalSeats} Kursi tertahan
                      </p>
                    </td>

                    {/* Total Amount & Payment Status */}
                    <td className="py-4 px-4 align-top whitespace-nowrap">
                      <p className="font-extrabold text-slate-900 text-xs md:text-sm">
                        {formatRupiah(b.totalAmount)}
                      </p>
                      {b.paymentStatus === "PARTIALLY_PAID" &&
                      b.settlementDeadline &&
                      new Date(b.settlementDeadline) < new Date() ? (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold mt-1 bg-rose-100 text-rose-800 border border-rose-300">
                          Terlambat Melunasi
                        </span>
                      ) : (
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold mt-1 ${
                            b.paymentStatus === "PAID"
                              ? "bg-emerald-100 text-emerald-800"
                              : b.paymentStatus === "PARTIALLY_PAID"
                              ? "bg-sky-100 text-sky-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {b.paymentStatus === "PAID"
                            ? "Lunas"
                            : b.paymentStatus === "PARTIALLY_PAID"
                            ? "DP Terbayar"
                            : "Belum Bayar"}
                        </span>
                      )}
                    </td>

                    {/* Status & Review Pill */}
                    <td className="py-4 px-4 align-top whitespace-nowrap space-y-1">
                      <div>
                        {b.status === "CONFIRMED" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                            Dikonfirmasi
                          </span>
                        )}
                        {b.status === "PENDING_PAYMENT" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                            Menunggu Bayar
                          </span>
                        )}
                        {b.status === "COMPLETED" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                            Selesai
                          </span>
                        )}
                        {b.status === "CANCELLED" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                            Dibatalkan
                          </span>
                        )}
                        {b.status === "REJECTED" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800">
                            Ditolak
                          </span>
                        )}
                      </div>

                      {/* Last-minute badge if applicable */}
                      {b.approvalStatus === "PENDING" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold bg-red-100 text-red-800 border border-red-200 animate-pulse">
                          ⚠️ Perlu Review
                        </span>
                      )}
                    </td>

                    {/* Action */}
                    <td className="py-4 px-4 md:px-6 align-top whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenDetail(b)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${b.approvalStatus === "PENDING"
                          ? "bg-amber-500 hover:bg-amber-600 text-white shadow-xs font-bold"
                          : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                      >
                        {b.approvalStatus === "PENDING" ? "Tinjau Pesanan" : "Rincian"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ─── Pagination Footer ────────────────────────────────────────── */}
        {!loading && pagination.totalPages > 1 && (
          <div className="p-4 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between text-xs text-slate-600">
            <p>
              Halaman <span className="font-bold">{pagination.page}</span> dari{" "}
              <span className="font-bold">{pagination.totalPages}</span> (Total{" "}
              {pagination.total} pesanan)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() =>
                  setPagination((p) => ({ ...p, page: Math.max(1, p.page - 1) }))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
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
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── Booking Detail & Review Modal ───────────────────────────────── */}
      {isDetailOpen && selectedBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 my-8 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 rounded-t-2xl shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900">
                    Rincian Pesanan #{selectedBooking.orderNumber}
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                    {selectedBooking.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dibuat pada {formatDateTimeID(selectedBooking.createdAt)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsDetailOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              {/* Review Alert for Last-Minute Booking */}
              {selectedBooking.approvalStatus === "PENDING" && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <span className="text-lg">⚠️</span>
                    <div>
                      <p className="font-bold text-sm">
                        Permintaan Persetujuan Pesanan Mendadak
                      </p>
                      <p className="text-amber-800 mt-0.5">
                        Pesanan ini dibuat setelah waktu batas akhir reservasi (cutoff). Harap periksa ketersediaan kuota fisik dan armada sebelum menyetujui.
                      </p>
                    </div>
                  </div>

                  {reviewError && (
                    <div className="p-2.5 rounded-lg bg-red-100 text-red-800 text-xs">
                      {reviewError}
                    </div>
                  )}

                  {!showRejectInput ? (
                    <div className="pt-2 flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={reviewing}
                        onClick={() => handleReviewDecision("APPROVE")}
                        className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                      >
                        {reviewing ? "Memproses..." : "✓ Setujui Pesanan"}
                      </button>

                      <button
                        type="button"
                        disabled={reviewing}
                        onClick={() => setShowRejectInput(true)}
                        className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs border border-red-200 transition cursor-pointer"
                      >
                        ✕ Tolak Pesanan
                      </button>
                    </div>
                  ) : (
                    <div className="pt-2 space-y-2 border-t border-amber-200">
                      <label className="block font-bold text-xs text-red-800">
                        Alasan Penolakan Pesanan:
                      </label>
                      <textarea
                        rows={2}
                        required
                        placeholder="Contoh: Kuota fisik jeep sudah penuh dan armada tidak mencukupi untuk tanggal ini..."
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-red-300 text-xs bg-white text-slate-900 focus:outline-red-500"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={reviewing}
                          onClick={() => handleReviewDecision("REJECT")}
                          className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                        >
                          {reviewing ? "Memproses..." : "Konfirmasi Tolak"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRejectInput(false)}
                          className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-amber-100"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Data Pelanggan */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                  Informasi Pelanggan
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Nama Lengkap:</span>
                    <strong className="text-slate-900">{selectedBooking.customerName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Nomor WhatsApp:</span>
                    <strong className="text-slate-900 font-mono">
                      {selectedBooking.customerPhone}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Email:</span>
                    <strong className="text-slate-900">{selectedBooking.customerEmail}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Titik Kumpul:</span>
                    <span className="text-slate-800">{selectedBooking.meetingPointSnapshot}</span>
                  </div>
                </div>

                {selectedBooking.specialRequests && (
                  <div className="pt-2 border-t border-slate-200">
                    <span className="text-slate-400 block text-[10px]">Permintaan Khusus:</span>
                    <p className="text-slate-800 italic">{selectedBooking.specialRequests}</p>
                  </div>
                )}
              </div>

              {/* Items Breakdown */}
              <div className="space-y-2">
                <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                  Rincian Item & Variasi Paket
                </p>
                <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-500 text-[10px] uppercase">
                      <tr>
                        <th className="p-3">Variasi Paket</th>
                        <th className="p-3">Harga Satuan</th>
                        <th className="p-3 text-center">Jumlah</th>
                        <th className="p-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedBooking.items.map((item) => (
                        <tr key={item.id}>
                          <td className="p-3 font-semibold text-slate-800">
                            {item.tierNameSnapshot}
                            <span className="block text-[10px] text-slate-400 font-normal">
                              {item.pricingTypeSnapshot === "PER_PERSON" ? "Per Orang" : "Per Rombongan"} ({item.seatCount} kursi)
                            </span>
                          </td>
                          <td className="p-3 text-slate-700">
                            {formatRupiah(item.unitPriceSnapshot)}
                          </td>
                          <td className="p-3 text-center font-bold text-slate-800">
                            {item.quantity}
                          </td>
                          <td className="p-3 text-right font-extrabold text-slate-900">
                            {formatRupiah(item.subtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Ringkasan Finansial */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-semibold text-slate-800">
                    {formatRupiah(selectedBooking.subtotalAmount)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-900">
                  <span>Total Tagihan</span>
                  <span className="text-sky-700">{formatRupiah(selectedBooking.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Sudah Dibayar</span>
                  <span>{formatRupiah(selectedBooking.paidAmount)}</span>
                </div>
              </div>

              {/* Pengaturan Pelunasan oleh Admin (Settlement Deadline) */}
              {selectedBooking.status === "CONFIRMED" &&
                selectedBooking.paymentStatus === "PARTIALLY_PAID" && (
                  <div className="p-4 rounded-xl bg-sky-50/80 border border-sky-200 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-bold text-sky-950 uppercase tracking-wider text-[11px]">
                          Pengaturan Pelunasan Sisa Tagihan (Settlement)
                        </p>
                        <p className="text-[11px] text-sky-800">
                          Sisa Tagihan:{" "}
                          <strong>
                            {formatRupiah(
                              Math.max(
                                0,
                                Number(selectedBooking.totalAmount) -
                                  Number(selectedBooking.paidAmount)
                              )
                            )}
                          </strong>
                        </p>
                      </div>
                      {selectedBooking.settlementDeadline ? (
                        new Date(selectedBooking.settlementDeadline) < new Date() ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                            Terlambat Melunasi
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            Pelunasan Aktif
                          </span>
                        )
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-300">
                          Belum Dibuka
                        </span>
                      )}
                    </div>

                    {settlementError && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px]">
                        {settlementError}
                      </div>
                    )}

                    <div className="space-y-2 pt-1 border-t border-sky-200/60">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        Batas Waktu Pelunasan (Settlement Deadline):
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="datetime-local"
                          value={customDeadline}
                          onChange={(e) => setCustomDeadline(e.target.value)}
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-sky-500 font-mono"
                        />
                        <button
                          type="button"
                          disabled={settlementSubmitting || !customDeadline}
                          onClick={() => handleSettlementAction("ACTIVATE")}
                          className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                          {settlementSubmitting
                            ? "Memproses..."
                            : selectedBooking.settlementDeadline
                            ? "Perbarui Batas Waktu"
                            : "Simpan & Buka Pelunasan"}
                        </button>
                        {selectedBooking.settlementDeadline && (
                          <button
                            type="button"
                            disabled={settlementSubmitting}
                            onClick={() => handleSettlementAction("DEACTIVATE")}
                            className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                          >
                            Tutup Pelunasan
                          </button>
                        )}
                      </div>
                      {selectedBooking.settlementDeadline && (
                        <p className="text-[10px] text-slate-500">
                          Batas waktu saat ini:{" "}
                          <strong>
                            {formatDateTimeID(selectedBooking.settlementDeadline)}
                          </strong>
                        </p>
                      )}
                    </div>
                  </div>
                )}

              {/* Cancellation Reason if cancelled */}
              {selectedBooking.cancellationReason && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
                  <p className="font-bold">Informasi Pembatalan:</p>
                  <p>{selectedBooking.cancellationReason}</p>
                  <p className="text-[10px] text-red-600">
                    Dibatalkan pada {formatDateTimeID(selectedBooking.cancelledAt)}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/70 rounded-b-2xl flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsDetailOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

