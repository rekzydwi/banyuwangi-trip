"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { formatIDR } from "@/lib/currency";
import {
  BuyerRefundSection,
  BUYER_REFUND_STATUS_META,
  type BuyerRefundDetail,
} from "@/components/account/BuyerRefundSection";

interface BookingItemDetail {
  id: string;
  tierNameSnapshot: string;
  pricingTypeSnapshot: string;
  unitPriceSnapshot: number | string;
  quantity: number;
  seatCount: number;
  subtotal: number | string;
}

interface BookingPaymentDetail {
  id: string;
  purpose: string;
  amount: number | string;
  status: string;
  paymentMethod: string | null;
  vaNumber: string | null;
  bank: string | null;
  billerCode?: string | null;
  billKey?: string | null;
  qrUrl: string | null;
  qrString?: string | null;
  expiryTime: string | null;
  paidAt: string | null;
  createdAt: string;
}

interface BuyerBooking {
  id: string;
  orderNumber: string;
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
  status: "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "EXPIRED";
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "FULLY_PAID";
  approvalStatus: "NOT_REQUIRED" | "PENDING" | "APPROVED" | "REJECTED";
  isLastMinute: boolean;
  isDeposit: boolean;
  depositAmount: number | string;
  settlementDueDate?: string | null;
  settlementAllowed?: boolean;
  settlementActivatedAt?: string | null;
  settlementDeadline?: string | null;
  reservationExpiresAt?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  specialRequests: string | null;
  cancellationReason: string | null;
  createdAt: string;
  trip: {
    id: string;
    title: string;
    slug: string;
    coverImage: string;
    durationLabel: string;
  } | null;
  items: BookingItemDetail[];
  payments: BookingPaymentDetail[];
  refunds?: BuyerRefundDetail[];
}

interface PaginationInfo {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&q=80&auto=format&fit=crop";

const STATUS_TABS = [
  { label: "Semua", value: "" },
  { label: "Menunggu Pembayaran", value: "PENDING_PAYMENT" },
  { label: "Dikonfirmasi", value: "CONFIRMED" },
  { label: "Selesai", value: "COMPLETED" },
  { label: "Dibatalkan", value: "CANCELLED" },
];

const PAYMENT_METHODS = [
  {
    id: "qris",
    name: "QRIS",
    description: "Scan instan via BCA Mobile, Livin, GoPay, ShopeePay, OVO, Dana",
    badge: "Instan & Praktis",
  },
  {
    id: "bca_va",
    name: "BCA Virtual Account",
    description: "Transfer via BCA Mobile, myBCA, KlikBCA, atau ATM BCA",
    badge: "Otomatis",
  },
  {
    id: "bni_va",
    name: "BNI Virtual Account",
    description: "Transfer via BNI Mobile Banking, Internet Banking, atau ATM BNI",
    badge: "Otomatis",
  },
  {
    id: "bri_va",
    name: "BRI Virtual Account (BRIVA)",
    description: "Transfer via BRImo, Internet Banking BRI, atau ATM BRI",
    badge: "Otomatis",
  },
  {
    id: "permata_va",
    name: "Permata Virtual Account",
    description: "Transfer via PermataMobile X atau ATM",
    badge: "Otomatis",
  },
  {
    id: "mandiri_va",
    name: "Mandiri Bill Payment",
    description: "Pembayaran via Livin' by Mandiri (E-Channel)",
    badge: "Otomatis",
  },
];

function BookingsListContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const initialStatus = searchParams.get("status") || "";
  const [selectedStatus, setSelectedStatus] = useState<string>(initialStatus);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [bookings, setBookings] = useState<BuyerBooking[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    perPage: 10,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Expanded booking item ID for viewing full details inline without broken links
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Modal Pembayaran State
  const [payModalBooking, setPayModalBooking] = useState<BuyerBooking | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>("qris");
  const [paySubmitting, setPaySubmitting] = useState<boolean>(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [paymentResult, setPaymentResult] = useState<{
    paymentId?: string;
    orderId?: string;
    grossAmount: number;
    paymentMethod: string;
    paymentType?: string;
    vaNumber?: string | null;
    bank?: string | null;
    billerCode?: string | null;
    billKey?: string | null;
    qrUrl?: string | null;
    qrString?: string | null;
    deepLinkUrl?: string | null;
    expiryTime?: string | null;
  } | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [payCheckSuccess, setPayCheckSuccess] = useState<string | null>(null);

  const openPayModal = (booking: BuyerBooking) => {
    setPayModalBooking(booking);
    setPayError(null);
    setCopyFeedback(null);
    setPayCheckSuccess(null);

    // Cek apakah booking ini sudah memiliki catatan payment aktif yang belum kedaluwarsa sesuai tujuan (DP vs Settlement)
    const isSettlement = booking.paymentStatus === "PARTIALLY_PAID";
    const activePendingPayment = booking.payments?.find(
      (p) =>
        p.status === "PENDING" &&
        (isSettlement
          ? p.purpose === "SETTLEMENT"
          : p.purpose === "DOWN_PAYMENT" || p.purpose === "FULL_PAYMENT") &&
        (!p.expiryTime || new Date(p.expiryTime).getTime() > Date.now())
    );

    if (activePendingPayment) {
      setSelectedPaymentMethod(activePendingPayment.paymentMethod || "qris");
      setPaymentResult({
        paymentId: activePendingPayment.id,
        paymentMethod: activePendingPayment.paymentMethod || "qris",
        grossAmount: Number(activePendingPayment.amount),
        vaNumber: activePendingPayment.vaNumber,
        bank: activePendingPayment.bank,
        billerCode: activePendingPayment.billerCode,
        billKey: activePendingPayment.billKey,
        qrUrl: activePendingPayment.qrUrl,
        qrString: activePendingPayment.qrString,
        expiryTime: activePendingPayment.expiryTime,
      });
    } else {
      setSelectedPaymentMethod("qris");
      setPaymentResult(null);
    }
  };

  const handleInitiatePayment = async (methodToUse?: string) => {
    if (!payModalBooking) return;
    const method = methodToUse || selectedPaymentMethod;
    try {
      setPaySubmitting(true);
      setPayError(null);
      setPayCheckSuccess(null);

      const res = await fetch(
        `/api/trips/bookings/${payModalBooking.orderNumber}/payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            paymentMethod: method,
            paymentScheme: payModalBooking.isDeposit ? "DEPOSIT" : "FULL",
            isDeposit: payModalBooking.isDeposit,
          }),
        }
      );

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(json?.error || "Gagal membuat instruksi pembayaran");
      }

      setPaymentResult(json.data);
      void fetchBookings();
    } catch (err: unknown) {
      setPayError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memproses pembayaran."
      );
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleCheckPaymentStatus = async () => {
    if (!payModalBooking) return;
    try {
      setPaySubmitting(true);
      setPayError(null);
      setPayCheckSuccess(null);

      // Panggil endpoint sinkronisasi rekonsiliasi pembayaran Midtrans
      let updatedBooking: BuyerBooking | null = null;
      let feedbackMessage = "";

      const syncRes = await fetch(
        `/api/trips/bookings/${payModalBooking.orderNumber}/sync-payment`,
        {
          method: "POST",
          credentials: "include",
          cache: "no-store",
        }
      );
      const syncJson = await syncRes.json().catch(() => null);

      if (syncRes.ok && syncJson?.data) {
        updatedBooking = syncJson.data as BuyerBooking;
        feedbackMessage = syncJson.message || "";
      } else {
        // Fallback panggil GET booking yang juga menjalankan auto-reconcile
        const getRes = await fetch(
          `/api/trips/bookings/${payModalBooking.orderNumber}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );
        const getJson = await getRes.json().catch(() => null);
        if (getRes.ok && getJson?.data) {
          updatedBooking = getJson.data as BuyerBooking;
          feedbackMessage = getJson.reconciliation?.message || "";
        }
      }

      if (updatedBooking) {
        setPayModalBooking(updatedBooking);
        await fetchBookings();

        if (
          updatedBooking.status === "CONFIRMED" ||
          updatedBooking.paymentStatus === "FULLY_PAID" ||
          updatedBooking.paymentStatus === "PARTIALLY_PAID"
        ) {
          setPayCheckSuccess(
            feedbackMessage ||
              "Pembayaran Anda telah diverifikasi! Pesanan Anda kini telah dikonfirmasi."
          );
        } else if (
          updatedBooking.status === "EXPIRED" ||
          syncJson?.reconciliation?.status === "EXPIRED"
        ) {
          setPayError("Waktu pembayaran telah kedaluwarsa di Midtrans.");
        } else if (
          updatedBooking.status === "CANCELLED" ||
          syncJson?.reconciliation?.status === "FAILED" ||
          syncJson?.reconciliation?.status === "CANCELLED"
        ) {
          setPayError("Pembayaran dibatalkan atau ditolak di Midtrans.");
        } else {
          setPayCheckSuccess(
            feedbackMessage ||
              "Pembayaran belum terdeteksi di sistem Midtrans. Silakan selesaikan pembayaran sesuai petunjuk."
          );
        }
      } else {
        setPayError(
          syncJson?.error ||
            "Gagal memeriksa status pembayaran. Pastikan koneksi internet Anda stabil."
        );
      }
    } catch (err) {
      console.error(err);
      setPayError("Terjadi kesalahan saat memeriksa status pembayaran.");
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleCopyText = (text: string, label: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopyFeedback(label);
      setTimeout(() => {
        setCopyFeedback((prev) => (prev === label ? null : prev));
      }, 2000);
    }
  };

  // Modal Pembatalan State
  const [cancelModalBooking, setCancelModalBooking] = useState<BuyerBooking | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [cancelSubmitting, setCancelSubmitting] = useState<boolean>(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelSuccess, setCancelSuccess] = useState<string | null>(null);

  const openCancelModal = (booking: BuyerBooking) => {
    setCancelModalBooking(booking);
    setCancelReason("");
    setCancelError(null);
    setCancelSuccess(null);
  };

  const handleCancelBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalBooking) return;
    if (!cancelReason.trim() || cancelReason.trim().length < 5) {
      setCancelError("Alasan pembatalan minimal 5 karakter.");
      return;
    }
    try {
      setCancelSubmitting(true);
      setCancelError(null);
      const res = await fetch(
        `/api/trips/bookings/${cancelModalBooking.orderNumber}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ reason: cancelReason.trim() }),
        }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error || "Gagal membatalkan pesanan");
      }
      setCancelSuccess(json.message || "Pesanan berhasil dibatalkan.");
      setExpandedId(cancelModalBooking.id);
      await fetchBookings();
    } catch (err: unknown) {
      setCancelError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memproses pembatalan pesanan."
      );
    } finally {
      setCancelSubmitting(false);
    }
  };

  // Redirect ke /login jika tidak ada user
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  // Fetch bookings data from existing GET /api/trips/bookings
  const fetchBookings = useCallback(async () => {
    if (!user) return;

    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      params.set("page", String(currentPage));
      params.set("perPage", "10");
      if (selectedStatus) {
        params.set("status", selectedStatus);
      }

      const res = await fetch(`/api/trips/bookings?${params.toString()}`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      if (!res.ok) {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || "Gagal mengambil daftar pesanan");
      }

      const json = await res.json();
      setBookings(json.data || []);
      setPagination(
        json.pagination || {
          page: 1,
          perPage: 10,
          total: json.data?.length || 0,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kendala saat memuat pesanan");
    } finally {
      setLoading(false);
    }
  }, [user, currentPage, selectedStatus, router]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  // Handle Tab Switch
  const handleTabChange = (statusValue: string) => {
    setSelectedStatus(statusValue);
    setCurrentPage(1);
    setExpandedId(null);
  };

  const toggleExpand = (bookingId: string) => {
    setExpandedId((prev) => (prev === bookingId ? null : bookingId));
  };

  // Helper date formatter
  const formatDate = (isoString: string) => {
    try {
      return new Date(isoString).toLocaleDateString("id-ID", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  if (authLoading || (!user && !error)) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-3 border-primary-600 border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-slate-500 font-medium">Memverifikasi sesi akun...</span>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Tab Navigasi Internal Akun */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <Link
          href="/account"
          className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-primary-600 hover:bg-slate-100 transition"
        >
          Ringkasan Akun
        </Link>
        <Link
          href="/account/bookings"
          className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-primary-600 text-white shadow-xs transition"
        >
          Pesanan Saya
          {pagination.total > 0 && (
            <span className="ml-1.5 px-2 py-0.2 rounded-full bg-white/20 text-white text-xs">
              {pagination.total}
            </span>
          )}
        </Link>
      </div>

      {/* Header Halaman Pesanan */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Pesanan Saya
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Kelola dan pantau seluruh status pemesanan paket wisata aktif maupun riwayat trip Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchBookings()}
          className="btn-secondary !text-xs font-semibold py-2 px-3 rounded-xl shrink-0 self-start sm:self-auto flex items-center gap-1.5 cursor-pointer"
          title="Muat ulang data"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>Segarkan</span>
        </button>
      </div>

      {/* Status Filter Tabs (Sesuai Struktur API) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-thin">
        {STATUS_TABS.map((tab) => {
          const isActive = selectedStatus === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => handleTabChange(tab.value)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                isActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Konten Utama */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 animate-pulse shadow-2xs"
            >
              <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                <div className="h-4 w-36 bg-slate-200 rounded" />
                <div className="h-6 w-24 bg-slate-200 rounded-md" />
              </div>
              <div className="flex gap-4 items-center">
                <div className="w-20 h-20 bg-slate-200 rounded-xl shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-1/2 bg-slate-200 rounded" />
                  <div className="h-3 w-1/3 bg-slate-100 rounded" />
                  <div className="h-3 w-1/4 bg-slate-100 rounded" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center max-w-md mx-auto shadow-sm space-y-3">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center font-bold text-lg">
            !
          </div>
          <h3 className="text-base font-bold text-slate-900">Gagal Memuat Pesanan</h3>
          <p className="text-xs text-slate-500 leading-relaxed">{error}</p>
          <button
            type="button"
            onClick={() => fetchBookings()}
            className="btn-primary text-xs font-semibold py-2 px-4 rounded-xl cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      ) : bookings.length === 0 ? (
        /* Empty State */
        <div className="bg-white rounded-2xl border border-slate-200 p-10 sm:p-14 text-center max-w-lg mx-auto shadow-2xs space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {selectedStatus
                ? "Tidak Ada Pesanan dengan Status Ini"
                : "Belum Ada Riwayat Pemesanan"}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
              {selectedStatus
                ? "Silakan pilih tab status lain untuk melihat riwayat pemesanan Anda."
                : "Anda belum pernah memesan paket wisata. Temukan paket open trip dan private tour impian Anda sekarang."}
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/#paket-wisata"
              className="btn-primary text-xs sm:text-sm font-semibold py-2.5 px-5 rounded-xl shadow-xs"
            >
              Jelajahi Paket Wisata
            </Link>
          </div>
        </div>
      ) : (
        /* Booking List */
        <div className="space-y-4">
          {bookings.map((booking) => {
            const isExpanded = expandedId === booking.id;
            const tripImage = booking.trip?.coverImage || FALLBACK_IMAGE;
            const latestPayment = booking.payments?.[0];

            return (
              <div
                key={booking.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs hover:shadow-xs transition"
              >
                {/* 1. Header Baris Pesanan */}
                <div className="p-4 sm:p-5 pb-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/40">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                      {booking.orderNumber}
                    </span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs text-slate-500">
                      Dipesan pada {formatDate(booking.createdAt)}
                    </span>
                  </div>

                  {/* Status Badges */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {/* Status Pemesanan */}
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md ${
                        booking.status === "CONFIRMED"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : booking.status === "PENDING_PAYMENT"
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : booking.status === "COMPLETED"
                          ? "bg-sky-50 text-sky-700 border border-sky-200"
                          : "bg-rose-50 text-rose-600 border border-rose-200"
                      }`}
                    >
                      {booking.status === "PENDING_PAYMENT"
                        ? "Menunggu Pembayaran"
                        : booking.status === "CONFIRMED"
                        ? "Dikonfirmasi"
                        : booking.status === "COMPLETED"
                        ? "Selesai"
                        : booking.status === "EXPIRED"
                        ? "Kedaluwarsa"
                        : "Dibatalkan"}
                    </span>

                    {/* Status Pembayaran */}
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                      {booking.paymentStatus === "FULLY_PAID"
                        ? "Lunas"
                        : booking.paymentStatus === "PARTIALLY_PAID"
                        ? "DP Terbayar"
                        : "Belum Bayar"}
                    </span>

                    {/* Status Refund Ringkas (Jika ada pengajuan refund) */}
                    {booking.refunds && booking.refunds.length > 0 && (() => {
                      const latestRefund = booking.refunds[0];
                      const refundMeta =
                        BUYER_REFUND_STATUS_META[latestRefund.status] ||
                        BUYER_REFUND_STATUS_META.REQUESTED;
                      return (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${refundMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${refundMeta.dotClass}`} />
                          <span>Refund: {refundMeta.label}</span>
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {/* 2. Ringkasan Informasi Paket Wisata */}
                <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                      <Image
                        src={tripImage}
                        alt={booking.tripTitleSnapshot}
                        fill
                        sizes="100px"
                        className="object-cover"
                      />
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 text-base sm:text-lg leading-snug line-clamp-2">
                        {booking.tripTitleSnapshot}
                      </h3>

                      <div className="mt-1 space-y-0.5 text-xs text-slate-600">
                        <p className="flex items-center gap-1.5">
                          <svg className="w-3.5 h-3.5 text-primary-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          <span>Keberangkatan: <strong>{formatDate(booking.departureDateSnapshot)}</strong></span>
                        </p>
                        <p className="flex items-center gap-1.5 text-slate-500">
                          <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                          </svg>
                          <span>{booking.totalParticipants} Peserta</span>
                          {booking.trip?.durationLabel && (
                            <>
                              <span>•</span>
                              <span>{booking.trip.durationLabel}</span>
                            </>
                          )}
                        </p>
                      </div>

                      {/* Link ke halaman detail paket trip yang sudah tersedia */}
                      {booking.trip?.slug && (
                        <Link
                          href={`/trips/${booking.trip.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700 mt-2"
                        >
                          <span>Lihat Halaman Paket Wisata</span>
                          <span>↗</span>
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Sisi Kanan: Rincian Biaya, Status Pembayaran & Aksi Bayar */}
                  <div className="flex flex-col items-start md:items-end justify-between pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 shrink-0 gap-2.5 min-w-[210px]">
                    <div className="space-y-0.5 text-left md:text-right w-full">
                      <span className="text-[10px] text-slate-400 block uppercase tracking-wider font-bold">
                        Rincian Biaya
                      </span>
                      <div className="text-base sm:text-lg font-extrabold text-slate-900">
                        {formatIDR(booking.totalAmount)}
                      </div>
                      {booking.isDeposit && (
                        <div className="text-[11px] font-semibold text-sky-700">
                          Uang Muka (DP): {formatIDR(booking.depositAmount)}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500">
                        Sudah Bayar: <span className="font-semibold text-slate-700">{formatIDR(booking.paidAmount)}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Sisa Tagihan: <span className="font-semibold text-slate-700">{formatIDR(Math.max(0, Number(booking.totalAmount) - Number(booking.paidAmount)))}</span>
                      </div>
                      {booking.paymentStatus === "PARTIALLY_PAID" && !booking.settlementDeadline && (
                        <span className="text-[10px] text-amber-700 font-medium block italic mt-0.5">
                          * Batas waktu pelunasan belum ditetapkan oleh admin
                        </span>
                      )}
                      {booking.paymentStatus === "PARTIALLY_PAID" && booking.settlementDeadline && new Date(booking.settlementDeadline) < new Date() && (
                        <span className="text-[10px] text-rose-600 font-medium block italic mt-0.5">
                          * Batas waktu pelunasan telah terlewati ({formatDate(booking.settlementDeadline)})
                        </span>
                      )}
                      {booking.paymentStatus === "PARTIALLY_PAID" && booking.settlementDeadline && new Date(booking.settlementDeadline) >= new Date() && (
                        <span className="text-[10px] text-emerald-700 font-medium block italic mt-0.5">
                          ✓ Pelunasan terbuka hingga {formatDate(booking.settlementDeadline)}
                        </span>
                      )}
                    </div>

                    {/* Tombol Aksi */}
                    <div className="flex items-center gap-2 flex-wrap justify-start md:justify-end w-full">
                      {/* Tombol Bayar Sekarang jika memenuhi syarat */}
                      {booking.status === "PENDING_PAYMENT" &&
                        booking.paymentStatus === "UNPAID" &&
                        booking.approvalStatus !== "PENDING" &&
                        booking.approvalStatus !== "REJECTED" && (
                          <button
                            type="button"
                            onClick={() => openPayModal(booking)}
                            className="bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold py-2 px-3.5 rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                            </svg>
                            <span>Bayar Sekarang</span>
                          </button>
                        )}

                      {/* Tombol Bayar Pelunasan jika admin sudah mengaktifkan settlement */}
                      {booking.status === "CONFIRMED" &&
                        booking.paymentStatus === "PARTIALLY_PAID" &&
                        booking.settlementDeadline &&
                        new Date(booking.settlementDeadline) >= new Date() && (
                          <button
                            type="button"
                            onClick={() => openPayModal(booking)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-2 px-3.5 rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span>Bayar Pelunasan</span>
                          </button>
                        )}

                      {/* Notifikasi jika Last-minute dan masih menunggu persetujuan admin */}
                      {booking.isLastMinute && booking.approvalStatus === "PENDING" && (
                        <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-xl flex items-center gap-1">
                          <span>⏳ Menunggu Persetujuan Admin</span>
                        </span>
                      )}

                      {/* Toggle Rincian */}
                      <button
                        type="button"
                        onClick={() => toggleExpand(booking.id)}
                        className="btn-secondary !text-xs font-semibold py-1.5 px-3 rounded-lg cursor-pointer flex items-center gap-1"
                        aria-expanded={isExpanded}
                      >
                        <span>{isExpanded ? "Tutup Rincian" : "Lihat Rincian"}</span>
                        <span className="transform transition-transform">{isExpanded ? "▴" : "▾"}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3. Panel Detail Inline (Expandable Accordion) */}
                {isExpanded && (
                  <div className="p-4 sm:p-5 pt-0 border-t border-slate-100 bg-slate-50/60 text-xs space-y-4 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-3">
                      {/* Kolom 1: Titik Kumpul */}
                      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 space-y-1">
                        <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block">
                          Titik Kumpul (Meeting Point)
                        </span>
                        <p className="font-medium text-slate-800 leading-snug">
                          {booking.meetingPointSnapshot}
                        </p>
                      </div>

                      {/* Kolom 2: Data Pemesan */}
                      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 space-y-1">
                        <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block">
                          Kontak Pemesan
                        </span>
                        <p className="font-semibold text-slate-900">{booking.customerName}</p>
                        <p className="text-slate-500">{booking.customerEmail}</p>
                        <p className="text-slate-500 font-mono">{booking.customerPhone}</p>
                      </div>

                      {/* Kolom 3: Status Pembayaran Terakhir */}
                      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 space-y-1 sm:col-span-2 lg:col-span-1">
                        <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block">
                          Informasi Pembayaran
                        </span>
                        {latestPayment ? (
                          <div className="space-y-0.5">
                            <p className="font-semibold text-slate-800">
                              Metode: {latestPayment.paymentMethod?.toUpperCase() || "Transfer Gateway"}
                            </p>
                            {latestPayment.vaNumber && (
                              <p className="font-mono text-slate-600">
                                VA: {latestPayment.vaNumber} ({latestPayment.bank?.toUpperCase()})
                              </p>
                            )}
                            <p className="text-slate-500">
                              Status: <strong className="text-slate-700">{latestPayment.status}</strong>
                            </p>
                          </div>
                        ) : (
                          <p className="text-slate-500 italic">
                            Belum ada transaksi pembayaran gateway tercatat.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Varian & Item yang Dipesan */}
                    {booking.items && booking.items.length > 0 && (
                      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 space-y-2">
                        <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block">
                          Rincian Varian Paket
                        </span>
                        <div className="divide-y divide-slate-100">
                          {booking.items.map((item) => (
                            <div key={item.id} className="py-1.5 flex justify-between items-center text-xs">
                              <div>
                                <span className="font-semibold text-slate-800">{item.tierNameSnapshot}</span>
                                <span className="text-slate-400 ml-2">× {item.quantity}</span>
                              </div>
                              <span className="font-mono font-bold text-slate-700">
                                {formatIDR(item.subtotal)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Kebijakan Pembatalan */}
                    {booking.cancellationPolicySnapshot && (
                      <div className="bg-amber-50/70 border border-amber-200/70 p-3 rounded-xl text-amber-900 text-[11px] leading-relaxed">
                        <strong>Kebijakan Pembatalan:</strong> {booking.cancellationPolicySnapshot}
                      </div>
                    )}

                    {/* Jika Sudah Dibatalkan */}
                    {booking.status === "CANCELLED" && booking.cancellationReason && (
                      <div className="bg-rose-50 border border-rose-200 p-3 rounded-xl text-rose-900 text-[11px] leading-relaxed">
                        <strong>Alasan Pembatalan:</strong> {booking.cancellationReason}
                      </div>
                    )}

                    {/* Pelacakan Refund & Formulir Rekening Refund */}
                    <BuyerRefundSection
                      orderNumber={booking.orderNumber}
                      bookingStatus={booking.status}
                      isDeposit={booking.isDeposit}
                      depositAmount={booking.depositAmount}
                      paidAmount={booking.paidAmount}
                      refunds={booking.refunds}
                      onRefreshBookings={fetchBookings}
                    />

                    {/* Aksi Pembayaran & Pembatalan Jika Masih Aktif */}
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
                      {booking.status === "PENDING_PAYMENT" &&
                      booking.paymentStatus === "UNPAID" &&
                      booking.approvalStatus !== "PENDING" &&
                      booking.approvalStatus !== "REJECTED" ? (
                        <button
                          type="button"
                          onClick={() => openPayModal(booking)}
                          className="bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold py-1.5 px-3.5 rounded-lg shadow-xs transition cursor-pointer flex items-center gap-1.5"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                          </svg>
                          <span>Lanjutkan Pembayaran DP</span>
                        </button>
                      ) : booking.status === "CONFIRMED" &&
                        booking.paymentStatus === "PARTIALLY_PAID" &&
                        booking.settlementDeadline &&
                        new Date(booking.settlementDeadline) >= new Date() ? (
                        <button
                          type="button"
                          onClick={() => openPayModal(booking)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 px-3.5 rounded-lg shadow-xs transition cursor-pointer flex items-center gap-1.5"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span>Bayar Pelunasan</span>
                        </button>
                      ) : (
                        <div />
                      )}

                      {(booking.status === "PENDING_PAYMENT" || booking.status === "CONFIRMED") && (
                        <button
                          type="button"
                          onClick={() => openCancelModal(booking)}
                          className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-200 transition cursor-pointer"
                        >
                          Batalkan Pesanan Ini
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Pagination Controls */}
          {pagination.totalPages > 1 && (
            <div className="pt-4 flex items-center justify-between text-xs text-slate-600">
              <span>
                Menampilkan halaman <strong>{pagination.page}</strong> dari <strong>{pagination.totalPages}</strong> ({pagination.total} pesanan)
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary !text-xs py-1.5 px-3 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={currentPage >= pagination.totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="btn-secondary !text-xs py-1.5 px-3 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Pembatalan Pesanan */}
      {cancelModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Batalkan Pemesanan #{cancelModalBooking.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setCancelModalBooking(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {cancelSuccess ? (
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold text-center">
                  {cancelSuccess}
                </div>
                <button
                  type="button"
                  onClick={() => setCancelModalBooking(null)}
                  className="w-full btn-primary text-xs font-bold py-2.5 rounded-xl cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            ) : (
              <form onSubmit={handleCancelBooking} className="space-y-4">
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
                  <p className="font-bold">Informasi Pembatalan:</p>
                  <p>
                    {cancelModalBooking.status === "PENDING_PAYMENT"
                      ? "Pesanan Anda belum dibayar. Pembatalan akan segera melepaskan kuota kursi yang ditahan."
                      : "Pembatalan pesanan yang telah dibayar akan diverifikasi sesuai ketentuan refund trip Banyuwangi. Uang muka (DP) bersifat non-refundable."}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Alasan Pembatalan <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Contoh: Perubahan jadwal perjalanan mendadak / keperluan keluarga..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Minimal 5 karakter</span>
                </div>

                {cancelError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {cancelError}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={cancelSubmitting}
                    className="flex-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold py-2.5 rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {cancelSubmitting ? "Memproses..." : "Konfirmasi Batalkan"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelModalBooking(null)}
                    className="btn-secondary text-xs font-semibold py-2.5 px-4 rounded-xl cursor-pointer"
                  >
                    Kembali
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Pembayaran Pesanan (Midtrans Gateway) */}
      {payModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in overflow-y-auto"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 my-8 max-h-[90vh] overflow-y-auto scrollbar-thin">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {payModalBooking.paymentStatus === "PARTIALLY_PAID"
                    ? `Pelunasan Pesanan #${payModalBooking.orderNumber}`
                    : `Pembayaran Pesanan #${payModalBooking.orderNumber}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {payModalBooking.tripTitleSnapshot}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalBooking(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Jika Pembayaran Terverifikasi Berhasil */}
            {payCheckSuccess &&
            (payModalBooking.status === "CONFIRMED" ||
              payModalBooking.paymentStatus === "PARTIALLY_PAID" ||
              payModalBooking.paymentStatus === "FULLY_PAID") ? (
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto text-xl font-bold">
                    ✓
                  </div>
                  <h4 className="text-base font-extrabold text-emerald-950">
                    Pembayaran Berhasil Diverifikasi!
                  </h4>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    {payCheckSuccess}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPayModalBooking(null);
                    void fetchBookings();
                  }}
                  className="w-full btn-primary text-xs font-bold py-2.5 rounded-xl cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            ) : paymentResult ? (
              /* Instruksi Pembayaran Aktif yang Dihasilkan Midtrans */
              <div className="space-y-4">
                {/* Nominal Tagihan Card */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    {payModalBooking.paymentStatus === "PARTIALLY_PAID"
                      ? "Nominal Pelunasan Sisa Tagihan"
                      : payModalBooking.isDeposit
                      ? "Nominal Uang Muka (DP 50%)"
                      : "Total Pembayaran"}
                  </span>
                  <div className="text-2xl font-black text-slate-900 tracking-tight">
                    {formatIDR(paymentResult.grossAmount)}
                  </div>
                  <span className="text-[10px] text-amber-700 font-medium block">
                    * Mohon transfer tepat sesuai nominal hingga digit terakhir
                  </span>
                  {paymentResult.expiryTime && (
                    <span className="text-[11px] text-slate-500 block pt-1">
                      Batas Waktu: <strong>{formatDate(paymentResult.expiryTime)}</strong>
                    </span>
                  )}
                </div>

                {/* Render Instruksi sesuai Metode */}
                {paymentResult.qrUrl ? (
                  /* QRIS Valid */
                  <div className="bg-white border border-slate-200 rounded-xl p-4 text-center space-y-3">
                    <span className="text-xs font-bold text-slate-900 block">
                      Scan QRIS Menggunakan Aplikasi E-Wallet / Mobile Banking
                    </span>
                    <div className="relative w-56 h-56 mx-auto bg-white p-2 border border-slate-200 rounded-xl shadow-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={paymentResult.qrUrl}
                        alt="Kode QRIS Pembayaran"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 max-w-xs mx-auto leading-relaxed">
                      Buka aplikasi BCA Mobile, Livin&apos; by Mandiri, GoPay, OVO, ShopeePay, atau m-Banking apa pun, lalu arahkan kamera ke kode QR di atas.
                    </p>
                  </div>
                ) : (paymentResult.paymentMethod === "qris" || paymentResult.paymentMethod === "gopay") ? (
                  /* Fallback ketika QRIS belum siap / qr_string belum diterima dari Gateway */
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 text-center space-y-3">
                    <div className="w-10 h-10 rounded-full bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center mx-auto">
                      <svg className="w-5 h-5 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-amber-900">
                        Instruksi QRIS Sedang Diproses Gateway
                      </h4>
                      <p className="text-[11px] text-amber-700 max-w-xs mx-auto leading-relaxed">
                        Kode QRIS resmi belum selesai diterbitkan oleh Midtrans. Silakan klik tombol <strong>&ldquo;Cek Status Pembayaran&rdquo;</strong> di bawah untuk menyinkronkan data atau memulihkan kode QRIS secara otomatis.
                      </p>
                    </div>
                  </div>
                ) : paymentResult.vaNumber && !paymentResult.billerCode ? (
                  /* Virtual Account (BCA / BNI / BRI / Permata) */
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">
                        Nomor Virtual Account ({paymentResult.bank?.toUpperCase() || paymentResult.paymentMethod.replace("_va", "").toUpperCase()})
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                        Verifikasi Otomatis
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="font-mono text-base sm:text-lg font-black text-slate-900 tracking-wider">
                        {paymentResult.vaNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(paymentResult.vaNumber!, "va")}
                        className="btn-secondary !text-xs font-bold py-1.5 px-3 rounded-lg cursor-pointer"
                      >
                        {copyFeedback === "va" ? "✓ Tersalin!" : "Salin"}
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-500 space-y-1">
                      <p className="font-semibold text-slate-700">Panduan Pembayaran:</p>
                      <ol className="list-decimal list-inside space-y-0.5 text-[11px]">
                        <li>Buka aplikasi Mobile Banking atau ATM bank pilihan Anda.</li>
                        <li>Pilih menu <strong>Transfer &gt; Virtual Account</strong>.</li>
                        <li>Masukkan nomor Virtual Account di atas.</li>
                        <li>Pastikan nama dan nominal tagihan sesuai, lalu selesaikan transaksi.</li>
                      </ol>
                    </div>
                  </div>
                ) : paymentResult.billerCode && paymentResult.billKey ? (
                  /* Mandiri Bill Payment (E-Channel) */
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <span className="text-xs font-bold text-slate-900 block">
                      Mandiri Bill Payment (E-Channel)
                    </span>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Kode Perusahaan (Biller Code):</span>
                          <span className="font-mono text-sm font-bold text-slate-800">
                            {paymentResult.billerCode}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(paymentResult.billerCode!, "biller")}
                          className="btn-secondary !text-xs py-1 px-2.5 rounded cursor-pointer"
                        >
                          {copyFeedback === "biller" ? "✓ Tersalin!" : "Salin"}
                        </button>
                      </div>

                      <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Kode Pembayaran (Bill Key):</span>
                          <span className="font-mono text-sm font-bold text-slate-800">
                            {paymentResult.billKey}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(paymentResult.billKey!, "key")}
                          className="btn-secondary !text-xs py-1 px-2.5 rounded cursor-pointer"
                        >
                          {copyFeedback === "key" ? "✓ Tersalin!" : "Salin"}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Notifikasi feedback verifikasi */}
                {payCheckSuccess && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    {payCheckSuccess}
                  </div>
                )}

                {/* Actions */}
                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    disabled={paySubmitting}
                    onClick={handleCheckPaymentStatus}
                    className="w-full bg-sky-500 hover:bg-sky-600 text-white text-xs sm:text-sm font-bold py-2.5 rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {paySubmitting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Memeriksa Status...</span>
                      </>
                    ) : (
                      <span>Cek Status Pembayaran</span>
                    )}
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentResult(null)}
                      className="flex-1 btn-secondary text-xs font-semibold py-2 px-3 rounded-xl cursor-pointer text-center"
                    >
                      Pilih Metode Lain
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPayModalBooking(null);
                        void fetchBookings();
                      }}
                      className="btn-secondary text-xs font-semibold py-2 px-4 rounded-xl cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Form Pemilihan Metode Pembayaran */
              <div className="space-y-4">
                {/* Ringkasan Pesanan Card */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Paket:</span>
                    <span className="font-bold text-slate-800 text-right">{payModalBooking.tripTitleSnapshot}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Keberangkatan:</span>
                    <span className="font-semibold text-slate-700">{formatDate(payModalBooking.departureDateSnapshot)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Jumlah Peserta:</span>
                    <span className="font-semibold text-slate-700">{payModalBooking.totalParticipants} Orang</span>
                  </div>
                  <div className="pt-1.5 border-t border-slate-200/80 flex justify-between items-center text-sm font-extrabold">
                    <span className="text-slate-800">
                      {payModalBooking.paymentStatus === "PARTIALLY_PAID"
                        ? "Sisa Tagihan Pelunasan:"
                        : payModalBooking.isDeposit
                        ? "Uang Muka (DP):"
                        : "Total Pembayaran Penuh:"}
                    </span>
                    <span className="text-sky-700">
                      {formatIDR(
                        payModalBooking.paymentStatus === "PARTIALLY_PAID"
                          ? Math.max(0, Number(payModalBooking.totalAmount) - Number(payModalBooking.paidAmount))
                          : payModalBooking.isDeposit
                          ? payModalBooking.depositAmount && Number(payModalBooking.depositAmount) > 0
                            ? payModalBooking.depositAmount
                            : Math.round(Number(payModalBooking.totalAmount) * 0.5)
                          : payModalBooking.totalAmount
                      )}
                    </span>
                  </div>
                  {payModalBooking.paymentStatus === "PARTIALLY_PAID" ? (
                    <p className="text-[10px] text-slate-500 leading-tight pt-0.5">
                      Total Biaya Trip: {formatIDR(payModalBooking.totalAmount)}. Sudah terbayar DP: {formatIDR(payModalBooking.paidAmount)}.
                      {payModalBooking.settlementDeadline && (
                        <span className="block text-amber-700 font-semibold pt-0.5">
                          Batas waktu pelunasan: {formatDate(payModalBooking.settlementDeadline)}
                        </span>
                      )}
                    </p>
                  ) : payModalBooking.isDeposit && (
                    <p className="text-[10px] text-slate-500 leading-tight pt-0.5">
                      Total Biaya Trip: {formatIDR(payModalBooking.totalAmount)}. Uang muka (DP) bersifat non-refundable. Sisa pelunasan dibayarkan setelah batas waktu ditetapkan admin.
                    </p>
                  )}
                </div>

                {/* Pilihan Skema Pembayaran (sebelum instruksi pembayaran dibuat) */}
                {payModalBooking.paymentStatus === "UNPAID" && !paymentResult && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <span className="text-xs font-bold text-slate-800 block">
                      Pilihan Skema Pembayaran
                    </span>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setPayModalBooking({
                            ...payModalBooking,
                            isDeposit: false,
                          })
                        }
                        className={`p-2.5 rounded-lg border text-left cursor-pointer transition ${
                          !payModalBooking.isDeposit
                            ? "border-sky-600 bg-sky-50 text-sky-950 font-bold ring-1 ring-sky-500"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <div>Bayar Penuh (100%)</div>
                        <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                          {formatIDR(payModalBooking.totalAmount)}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPayModalBooking({
                            ...payModalBooking,
                            isDeposit: true,
                          })
                        }
                        className={`p-2.5 rounded-lg border text-left cursor-pointer transition ${
                          payModalBooking.isDeposit
                            ? "border-sky-600 bg-sky-50 text-sky-950 font-bold ring-1 ring-sky-500"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <div>Bayar Uang Muka (DP)</div>
                        <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                          {formatIDR(
                            payModalBooking.depositAmount &&
                              Number(payModalBooking.depositAmount) > 0
                              ? payModalBooking.depositAmount
                              : Math.round(Number(payModalBooking.totalAmount) * 0.5)
                          )}
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* Metode Pembayaran Selection */}
                <div>
                  <label className="text-xs font-bold text-slate-800 block mb-2 uppercase tracking-wide">
                    Pilih Saluran Pembayaran (Midtrans Gateway)
                  </label>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1 scrollbar-thin">
                    {PAYMENT_METHODS.map((method) => {
                      const isSelected = selectedPaymentMethod === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setSelectedPaymentMethod(method.id)}
                          className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between text-xs cursor-pointer ${
                            isSelected
                              ? "border-sky-500 bg-sky-50/60 ring-1 ring-sky-500"
                              : "border-slate-200 hover:border-slate-300 bg-white"
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="font-bold text-slate-900 flex items-center gap-2">
                              <span>{method.name}</span>
                              <span className="text-[10px] font-semibold px-2 py-0.2 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                {method.badge}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {method.description}
                            </p>
                          </div>
                          <div
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? "border-sky-600 bg-sky-600"
                                : "border-slate-300"
                            }`}
                          >
                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Error Banner */}
                {payError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed">
                    {payError}
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    disabled={paySubmitting}
                    onClick={() => handleInitiatePayment()}
                    className="flex-1 bg-sky-500 hover:bg-sky-600 text-white text-xs sm:text-sm font-bold py-2.5 rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {paySubmitting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Membuat Pembayaran...</span>
                      </>
                    ) : (
                      <span>Lanjutkan Pembayaran</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayModalBooking(null)}
                    className="btn-secondary text-xs sm:text-sm font-semibold py-2.5 px-4 rounded-xl cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BuyerBookingsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <Navbar />

      {/* Breadcrumb Header */}
      <section className="bg-white border-b border-slate-200/80 py-3.5">
        <div className="container-wide flex items-center justify-between text-xs text-slate-500">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 flex-wrap">
            <Link href="/" className="hover:text-primary-600 font-medium transition-colors">
              Beranda
            </Link>
            <span>/</span>
            <Link href="/account" className="hover:text-primary-600 font-medium transition-colors">
              Akun Saya
            </Link>
            <span>/</span>
            <span className="text-slate-900 font-semibold">Pesanan Saya</span>
          </nav>
        </div>
      </section>

      {/* Content Container with Suspense boundary */}
      <main className="flex-1 container-wide py-8 sm:py-10 max-w-5xl">
        <Suspense
          fallback={
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <div className="w-10 h-10 border-3 border-primary-600 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs text-slate-500 font-medium">Memuat pesanan...</span>
            </div>
          }
        >
          <BookingsListContent />
        </Suspense>
      </main>

      <Footer />
    </div>
  );
}
