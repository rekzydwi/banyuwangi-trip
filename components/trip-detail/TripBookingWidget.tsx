"use client";

import { useState, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import type {
  TripDetailScheduleItem,
  TripDetailTierItem,
} from "@/lib/trip-service";
import { formatIDR } from "@/lib/currency";

interface TripBookingWidgetProps {
  tripId?: string;
  tripTitle: string;
  tripSlug: string;
  meetingPointName: string;
  schedules: TripDetailScheduleItem[];
  packageTiers: TripDetailTierItem[];
  depositConfig?: {
    type: "PERCENTAGE" | "FIXED";
    value: number;
  };
}

export function TripBookingWidget({
  tripId = "",
  tripTitle,
  tripSlug,
  meetingPointName,
  schedules,
  packageTiers,
  depositConfig,
}: TripBookingWidgetProps) {
  const router = useRouter();
  const { user } = useAuth();

  // 1. Initial Schedule Selection (pick first bookable schedule, or first schedule)
  const availableSchedules = useMemo(
    () => schedules.filter((s) => s.isBookable),
    [schedules]
  );

  const initialScheduleId = availableSchedules.length > 0
    ? availableSchedules[0].id
    : schedules[0]?.id || "";

  const [selectedScheduleId, setSelectedScheduleId] = useState<string>(initialScheduleId);

  // 2. Initial Package Tier Selection
  const initialTierId = packageTiers[0]?.id || "";
  const [selectedTierId, setSelectedTierId] = useState<string>(initialTierId);

  // Active Schedule & Tier Objects
  const activeSchedule = useMemo(
    () => schedules.find((s) => s.id === selectedScheduleId) || null,
    [schedules, selectedScheduleId]
  );

  const activeTier = useMemo(
    () => packageTiers.find((t) => t.id === selectedTierId) || packageTiers[0] || null,
    [packageTiers, selectedTierId]
  );

  // Active Schedule Package
  const activeSchedulePackage = useMemo(() => {
    if (!activeSchedule || !activeTier) return null;
    return activeSchedule.packages.find((p) => p.packageTierId === activeTier.id) || null;
  }, [activeSchedule, activeTier]);

  // Determine Effective Unit Price
  const unitPrice = useMemo(() => {
    if (!activeTier) return 0;
    if (activeSchedulePackage) {
      return activeSchedulePackage.effectivePrice;
    }
    return activeTier.basePrice;
  }, [activeTier, activeSchedulePackage]);

  // 3. Participant Count State
  const minCount = activeTier?.minParticipants || 1;
  const [participantCount, setParticipantCount] = useState<number>(minCount);

  // Adjust participant count if activeTier changes
  const handleTierChange = (tierId: string) => {
    setSelectedTierId(tierId);
    const targetTier = packageTiers.find((t) => t.id === tierId);
    if (targetTier && participantCount < targetTier.minParticipants) {
      setParticipantCount(targetTier.minParticipants);
    }
  };

  // Remaining Seats on active schedule
  const maxSeats = useMemo(() => {
    if (!activeSchedule) return 50;
    const quotaCap = activeSchedule.availableSeats;
    if (activeTier?.maxParticipants) {
      return Math.min(quotaCap, activeTier.maxParticipants);
    }
    return quotaCap;
  }, [activeSchedule, activeTier]);

  // Price Calculation
  const totalPrice = useMemo(() => {
    if (!activeTier) return 0;
    if (activeTier.pricingType === "PER_GROUP") {
      return unitPrice;
    }
    return unitPrice * participantCount;
  }, [activeTier, unitPrice, participantCount]);

  // SEC-06: Idempotency Key - persistent across retries, renewed only after successful checkout
  const idempotencyKeyRef = useRef<string>(
    `chk_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`
  );

  // Snapshot mounted timestamp for pure render calculation
  const [mountTime] = useState(() => Date.now());

  // Deposit Eligibility (departure > 7 days)
  const isDepositEligible = useMemo(() => {
    if (!activeSchedule) return false;
    const departureTime = new Date(activeSchedule.departureDate).getTime();
    const daysUntilDeparture = (departureTime - mountTime) / (1000 * 60 * 60 * 24);
    return daysUntilDeparture > 7;
  }, [activeSchedule, mountTime]);

  const [isDeposit, setIsDeposit] = useState<boolean>(false);

  const dpConfig = useMemo(() => {
    return depositConfig || { type: "PERCENTAGE" as const, value: 50 };
  }, [depositConfig]);

  const depositAmount = useMemo(() => {
    if (dpConfig.type === "FIXED") {
      return Math.min(totalPrice, Math.round(dpConfig.value));
    }
    return Math.round(totalPrice * (dpConfig.value / 100));
  }, [totalPrice, dpConfig]);

  const depositLabel = useMemo(() => {
    if (dpConfig.type === "FIXED") {
      return `Uang Muka (DP Rp${dpConfig.value.toLocaleString("id-ID")})`;
    }
    return `Uang Muka (DP ${dpConfig.value}%)`;
  }, [dpConfig]);

  // Form Fields State initialized from current user if present
  const [customerName, setCustomerName] = useState<string>(() => user?.name || "");
  const [customerEmail, setCustomerEmail] = useState<string>(() => user?.email || "");
  const [customerPhone, setCustomerPhone] = useState<string>(() => user?.phone || "");
  const [specialRequests, setSpecialRequests] = useState<string>("");

  // Sync user details during render when user object arrives asynchronously
  const [prevUser, setPrevUser] = useState(user);
  if (prevUser !== user) {
    setPrevUser(user);
    if (user) {
      if (!customerName && user.name) setCustomerName(user.name);
      if (!customerEmail && user.email) setCustomerEmail(user.email);
      if (!customerPhone && user.phone) setCustomerPhone(user.phone);
    }
  }

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successBooking, setSuccessBooking] = useState<{
    orderNumber: string;
    approvalStatus: string;
    totalAmount: number;
    depositAmount?: number;
    isDeposit: boolean;
  } | null>(null);

  // Format Dates
  const formatDeparture = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString("id-ID", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  // WhatsApp Fallback
  const handleProceedWhatsApp = () => {
    const formattedDate = activeSchedule
      ? formatDeparture(activeSchedule.departureDate)
      : "Menyesuaikan Ketersediaan";

    const tierName = activeTier ? activeTier.name : "Reguler";
    const pricingUnit = activeTier?.pricingType === "PER_GROUP" ? "grup" : "orang";

    const message = [
      `Halo Admin Banyuwangi Trip, saya ingin konsultasi pemesanan paket wisata:`,
      `• Paket: *${tripTitle}*`,
      `• Varian Paket: *${tierName}*`,
      `• Tanggal Keberangkatan: *${formattedDate}*`,
      `• Titik Kumpul: *${meetingPointName}*`,
      `• Jumlah Peserta: *${participantCount} ${pricingUnit}*`,
      `• Estimasi Total: *${formatIDR(totalPrice)}*`,
      ``,
      `Mohon informasi lebih lanjut mengenai jadwal dan ketersediaan kuota. Terima kasih!`,
    ].join("\n");

    const waUrl = `https://wa.me/6281234567890?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  // Submit Real Booking
  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId || !activeSchedule || !activeSchedulePackage) {
      setSubmitError("Jadwal atau variasi paket yang dipilih belum lengkap.");
      return;
    }

    if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
      setSubmitError("Mohon lengkapi Nama, Email, dan No. WhatsApp.");
      return;
    }

    try {
      setSubmitting(true);
      setSubmitError(null);

      const idempotencyKey = idempotencyKeyRef.current;
      const payload = {
        tripId,
        scheduleId: activeSchedule.id,
        items: [
          {
            schedulePackageId: activeSchedulePackage.schedulePackageId,
            quantity: participantCount,
          },
        ],
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        specialRequests: specialRequests.trim() || undefined,
        isDeposit,
        idempotencyKey,
      };

      const res = await fetch("/api/trips/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error("UNAUTHORIZED");
        }
        throw new Error(json?.error || "Gagal membuat pemesanan paket wisata");
      }

      // Renew idempotency key for any future new checkout
      idempotencyKeyRef.current = `chk_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;

      const bookingData = json.data?.booking || json.booking || json;
      setSuccessBooking({
        orderNumber: bookingData.orderNumber,
        approvalStatus: bookingData.approvalStatus,
        totalAmount: Number(bookingData.totalAmount || totalPrice),
        depositAmount: bookingData.depositAmount ? Number(bookingData.depositAmount) : undefined,
        isDeposit: Boolean(bookingData.isDeposit),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat memproses pesanan";
      if (msg === "UNAUTHORIZED") {
        setSubmitError("Sesi Anda belum terautentikasi. Silakan masuk terlebih dahulu.");
      } else {
        setSubmitError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isScheduleSoldOut = activeSchedule ? activeSchedule.availableSeats <= 0 : false;
  const isBookable = activeSchedule ? activeSchedule.isBookable : schedules.length === 0;

  return (
    <>
      {/* ─── DESKTOP & EMBEDDED WIDGET ─── */}
      <div
        id="booking-section"
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 sticky top-20 space-y-5"
      >
        {/* Header Price Display */}
        <div className="pb-4 border-b border-slate-100">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Mulai Dari
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {formatIDR(unitPrice)}
            </span>
            <span className="text-xs font-medium text-slate-500">
              /{activeTier?.pricingType === "PER_GROUP" ? "grup" : "orang"}
            </span>
          </div>
          {activeTier && (
            <p className="text-xs text-emerald-700 font-semibold mt-1">
              Varian aktif: {activeTier.name}
            </p>
          )}
        </div>

        {/* 1. Pilih Jadwal Keberangkatan */}
        <div>
          <label className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2 flex items-center justify-between">
            <span>Pilih Tanggal Keberangkatan</span>
            {schedules.length > 0 && (
              <span className="text-[11px] font-normal text-slate-400">
                {availableSchedules.length} tanggal tersedia
              </span>
            )}
          </label>

          {schedules.length > 0 ? (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
              {schedules.map((s) => {
                const isSelected = s.id === selectedScheduleId;
                const isFull = s.availableSeats <= 0;
                const depTime = new Date(s.departureDate).getTime();
                const isDeparted = Date.now() >= depTime;
                const isPast = s.isPastCutoff;
                const disabled = isFull || isDeparted;

                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedScheduleId(s.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between text-xs cursor-pointer ${
                      isSelected
                        ? "border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-500"
                        : disabled
                        ? "border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <svg
                          className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                          />
                        </svg>
                        <span className="truncate">{formatDeparture(s.departureDate)}</span>
                      </div>
                      {s.returnDate && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Kembali: {formatDeparture(s.returnDate)}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      {isDeparted ? (
                        <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-500">
                          Selesai
                        </span>
                      ) : isFull ? (
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 border border-rose-200">
                          Penuh
                        </span>
                      ) : isPast ? (
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-300">
                          Last-Minute (Persetujuan Admin)
                        </span>
                      ) : (
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Sisa {s.availableSeats} kursi
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-600">
              <p className="font-semibold text-slate-800 mb-0.5">Jadwal Fleksibel / Sesuai Permintaan</p>
              <p className="text-[11px] text-slate-500">
                Pemesanan paket ini melayani jadwal custom. Tanggal keberangkatan dapat disesuaikan langsung dengan admin.
              </p>
            </div>
          )}

          {/* Alert Jadwal Last-Minute (Mulai H-2) */}
          {activeSchedule?.isPastCutoff && !isScheduleSoldOut && (
            <div className="mt-2.5 p-3 bg-amber-50/90 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <span className="text-amber-600">⚠️</span>
                <span>Jadwal Last-Minute (Mulai H-2)</span>
              </div>
              <p className="text-[11px] leading-relaxed text-amber-800">
                Pemesanan jadwal ini berada dalam 48 jam sebelum keberangkatan. Kuota kursi Anda akan langsung ditahan sementara, namun pembayaran baru dapat dilakukan setelah pesanan ditinjau &amp; disetujui oleh admin.
              </p>
            </div>
          )}
        </div>

        {/* 2. Pilihan Variasi Paket (Package Tiers) */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide mb-2">
            Pilihan Variasi Paket
          </label>
          <div className="space-y-2">
            {packageTiers.map((tier) => {
              const isSelected = tier.id === selectedTierId;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => handleTierChange(tier.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between text-xs cursor-pointer ${
                    isSelected
                      ? "border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-500"
                      : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900">{tier.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {tier.pricingType === "PER_GROUP" ? "Harga per rombongan" : "Harga per individu"}
                      {tier.minParticipants > 1 ? ` • Min. ${tier.minParticipants} org` : ""}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-emerald-700 text-xs sm:text-sm">
                      {formatIDR(tier.basePrice)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Jumlah Peserta */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              Jumlah Peserta
            </label>
            <span className="text-[11px] text-slate-500 font-medium">
              {activeTier?.pricingType === "PER_GROUP"
                ? "Termasuk dalam 1 grup"
                : `Min. ${minCount} org`}
            </span>
          </div>

          <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-2">
            <button
              type="button"
              disabled={participantCount <= minCount}
              onClick={() => setParticipantCount((prev) => Math.max(minCount, prev - 1))}
              className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold flex items-center justify-center hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              −
            </button>
            <div className="text-center font-bold text-slate-900 text-sm">
              <span>{participantCount}</span>
              <span className="text-xs font-normal text-slate-500 ml-1">
                {activeTier?.pricingType === "PER_GROUP" ? "grup" : "orang"}
              </span>
            </div>
            <button
              type="button"
              disabled={participantCount >= maxSeats}
              onClick={() => setParticipantCount((prev) => Math.min(maxSeats, prev + 1))}
              className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold flex items-center justify-center hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {/* 4. Total Ringkasan Harga */}
        <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Harga Satuan:</span>
            <span className="font-semibold text-slate-900">{formatIDR(unitPrice)}</span>
          </div>
          {activeTier?.pricingType === "PER_PERSON" && (
            <div className="flex justify-between text-slate-600">
              <span>Jumlah Peserta:</span>
              <span className="font-semibold text-slate-900">{participantCount} Orang</span>
            </div>
          )}
          <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline text-sm">
            <span className="font-bold text-slate-900">Total Biaya:</span>
            <span className="font-extrabold text-emerald-700 text-base sm:text-lg">
              {formatIDR(totalPrice)}
            </span>
          </div>
        </div>

        {/* 5. Tombol Booking CTA */}
        <button
          type="button"
          disabled={isScheduleSoldOut || !isBookable}
          onClick={() => {
            setSubmitError(null);
            setSuccessBooking(null);
            setModalOpen(true);
          }}
          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold py-3 rounded-xl shadow-md transition-all active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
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
              d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z"
            />
          </svg>
          <span>Pesan Paket Wisata</span>
        </button>

        {/* Security & Guarantee Note */}
        <div className="text-[11px] text-slate-400 space-y-1 pt-1 text-center">
          <p className="flex items-center justify-center gap-1">
            <svg className="w-3.5 h-3.5 text-emerald-500 shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <span>Reservasi transparan & kuota terlindungi</span>
          </p>
          <p>Tanpa biaya tersembunyi</p>
        </div>
      </div>

      {/* ─── MOBILE FLOATING ACTION BAR ─── */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 sm:hidden shadow-lg flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] text-slate-500 font-semibold block uppercase">
            Estimasi Biaya
          </span>
          <span className="text-base font-extrabold text-emerald-700 leading-tight block">
            {formatIDR(totalPrice)}
          </span>
          <span className="text-[10px] text-slate-500">
            {participantCount} {activeTier?.pricingType === "PER_GROUP" ? "grup" : "org"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            const el = document.getElementById("booking-section");
            if (el) {
              el.scrollIntoView({ behavior: "smooth" });
            } else {
              setModalOpen(true);
            }
          }}
          className="bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-sm shrink-0 active:scale-98"
        >
          Lanjut Pemesanan
        </button>
      </div>

      {/* ─── REAL BOOKING FORM MODAL ─── */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  ✓
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  {successBooking ? "Reservasi Berhasil" : "Konfirmasi Reservasi"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                title="Tutup Modal"
              >
                ✕
              </button>
            </div>

            {/* If Booking Already Succeeded */}
            {successBooking ? (
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto text-xl font-bold">
                    ✓
                  </div>
                  <h4 className="text-base font-extrabold text-emerald-950">
                    Pemesanan Anda Berhasil Dicatat!
                  </h4>
                  <p className="text-xs text-emerald-800">
                    Nomor Pesanan Anda:{" "}
                    <strong className="font-mono text-slate-900 bg-white px-2 py-0.5 rounded border border-emerald-300">
                      {successBooking.orderNumber}
                    </strong>
                  </p>
                </div>

                {successBooking.approvalStatus === "PENDING" ? (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                    <p className="font-bold text-amber-950 flex items-center gap-1.5">
                      <span>⏳</span> Menunggu Persetujuan Admin (Jadwal Last-Minute H-2)
                    </p>
                    <p className="leading-relaxed">
                      Pesanan Anda dibuat dalam periode 48 jam sebelum keberangkatan (H-2). Kuota kursi Anda sudah berhasil diamankan (ditahan sementara), namun pembayaran baru dapat dilakukan setelah admin menyetujui pesanan Anda.
                    </p>
                    <p className="text-[11px] text-amber-700 font-medium">
                      Status pesanan dapat dipantau langsung melalui halaman Akun Pesanan Anda.
                    </p>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                    <p className="font-bold text-slate-900">Status Pembayaran:</p>
                    <p>
                      {successBooking.isDeposit
                        ? `${depositLabel}: ${formatIDR(successBooking.depositAmount || 0)} (Total: ${formatIDR(successBooking.totalAmount)})`
                        : `Total Pembayaran: ${formatIDR(successBooking.totalAmount)}`}
                    </p>
                    <p className="text-slate-500 text-[11px] mt-1">
                      Silakan lanjutkan proses pembayaran di halaman akun pesanan Anda.
                    </p>
                  </div>
                )}

                <div className="pt-2 flex flex-col sm:flex-row gap-2">
                  <Link
                    href="/account/bookings"
                    className="flex-1 bg-sky-500 hover:bg-sky-600 text-white text-xs sm:text-sm font-bold py-2.5 rounded-xl text-center shadow-sm transition"
                  >
                    Buka Halaman Pesanan Saya
                  </Link>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="btn-secondary text-xs sm:text-sm font-semibold py-2.5 px-4 rounded-xl cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              /* Booking Form */
              <form onSubmit={handleCreateBooking} className="space-y-4">
                {/* Rangkuman Rincian Paket */}
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-2 text-xs">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Paket Wisata:</span>
                    <span className="font-bold text-slate-900 text-sm leading-snug">{tripTitle}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60">
                    <div>
                      <span className="text-slate-500 block text-[11px]">Varian Paket:</span>
                      <span className="font-semibold text-slate-800">{activeTier?.name}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Keberangkatan:</span>
                      <span className="font-semibold text-slate-800">
                        {activeSchedule ? formatDeparture(activeSchedule.departureDate) : "Custom"}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60">
                    <div>
                      <span className="text-slate-500 block text-[11px]">Peserta:</span>
                      <span className="font-semibold text-slate-800">
                        {participantCount} {activeTier?.pricingType === "PER_GROUP" ? "Grup" : "Orang"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Total Biaya:</span>
                      <span className="font-extrabold text-emerald-700">{formatIDR(totalPrice)}</span>
                    </div>
                  </div>
                </div>

                {/* Opsi Pembayaran: Full vs DP */}
                {isDepositEligible && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <span className="text-xs font-bold text-slate-800 block">
                      Pilihan Skema Pembayaran
                    </span>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setIsDeposit(false)}
                        className={`p-2.5 rounded-lg border text-left cursor-pointer transition ${
                          !isDeposit
                            ? "border-emerald-600 bg-emerald-50/50 text-emerald-950 font-bold ring-1 ring-emerald-500"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <div>Pembayaran Penuh</div>
                        <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                          {formatIDR(totalPrice)}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsDeposit(true)}
                        className={`p-2.5 rounded-lg border text-left cursor-pointer transition ${
                          isDeposit
                            ? "border-emerald-600 bg-emerald-50/50 text-emerald-950 font-bold ring-1 ring-emerald-500"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <div>{depositLabel}</div>
                        <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                          {formatIDR(depositAmount)}
                        </div>
                      </button>
                    </div>
                    {isDeposit && (
                      <p className="text-[10px] text-amber-700 mt-1">
                        * DP bersifat non-refundable sesuai ketentuan pemesanan. Sisa pelunasan dibayarkan sebelum batas waktu H-3.
                      </p>
                    )}
                  </div>
                )}

                {/* Notifikasi Login jika belum login */}
                {!user ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-3">
                    <p className="font-semibold">
                      Anda belum masuk ke akun. Silakan login terlebih dahulu untuk membuat pesanan dan menyimpan riwayat transaksi secara aman.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => router.push(`/login?redirect=/trips/${tripSlug}`)}
                        className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        Masuk Akun Sekarang
                      </button>
                      <button
                        type="button"
                        onClick={handleProceedWhatsApp}
                        className="bg-white border border-amber-300 text-amber-900 font-semibold px-3 py-1.5 rounded-lg hover:bg-amber-100 cursor-pointer"
                      >
                        Atau via WhatsApp
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Form Input Identitas Pemesan */
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Nama Lengkap Pemesan <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Contoh: Budi Santoso"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Email Konfirmasi <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="email"
                          required
                          value={customerEmail}
                          onChange={(e) => setCustomerEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          No. WhatsApp / HP <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="tel"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="08123456789"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Catatan / Permintaan Khusus (Opsional)
                      </label>
                      <textarea
                        rows={2}
                        value={specialRequests}
                        onChange={(e) => setSpecialRequests(e.target.value)}
                        placeholder="Contoh: Permintaan vegetarian, penjemputan stasiun, dsb."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Error Alert */}
                {submitError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {submitError}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  {user && (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold py-2.5 rounded-xl shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Memproses Pesanan...</span>
                        </>
                      ) : (
                        <span>Konfirmasi & Buat Pesanan</span>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleProceedWhatsApp}
                    className="border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-xs sm:text-sm font-semibold py-2.5 px-3 rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>Konsultasi WA</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="btn-secondary text-xs sm:text-sm font-semibold py-2.5 px-3 rounded-xl cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
