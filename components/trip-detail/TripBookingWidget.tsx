"use client";

import { useState, useMemo } from "react";
import type {
  TripDetailScheduleItem,
  TripDetailTierItem,
} from "@/lib/trip-service";
import { formatIDR } from "@/lib/currency";

interface TripBookingWidgetProps {
  tripTitle: string;
  tripSlug: string;
  meetingPointName: string;
  schedules: TripDetailScheduleItem[];
  packageTiers: TripDetailTierItem[];
}

export function TripBookingWidget({
  tripTitle,
  meetingPointName,
  schedules,
  packageTiers,
}: TripBookingWidgetProps) {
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

  // Determine Effective Unit Price (check schedule package overrides if any)
  const unitPrice = useMemo(() => {
    if (!activeTier) return 0;
    if (activeSchedule) {
      const sp = activeSchedule.packages.find((p) => p.packageTierId === activeTier.id);
      if (sp) return sp.effectivePrice;
    }
    return activeTier.basePrice;
  }, [activeSchedule, activeTier]);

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

  // Modal State for Next Step Booking
  const [modalOpen, setModalOpen] = useState(false);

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

  // WhatsApp Redirect Handler
  const handleProceedWhatsApp = () => {
    const formattedDate = activeSchedule
      ? formatDeparture(activeSchedule.departureDate)
      : "Menyesuaikan Ketersediaan";

    const tierName = activeTier ? activeTier.name : "Reguler";
    const pricingUnit = activeTier?.pricingType === "PER_GROUP" ? "grup" : "orang";

    const message = [
      `Halo Admin Banyuwangi Trip, saya ingin melanjutkan pemesanan paket wisata:`,
      `• Paket: *${tripTitle}*`,
      `• Varian Paket: *${tierName}*`,
      `• Tanggal Keberangkatan: *${formattedDate}*`,
      `• Titik Kumpul: *${meetingPointName}*`,
      `• Jumlah Peserta: *${participantCount} ${pricingUnit}*`,
      `• Estimasi Total: *${formatIDR(totalPrice)}*`,
      ``,
      `Mohon dibantu konfirmasi ketersediaan kuota dan instruksi langkah berikutnya. Terima kasih!`,
    ].join("\n");

    const waUrl = `https://wa.me/6281234567890?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    setModalOpen(false);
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
            <p className="text-xs text-primary-600 font-semibold mt-1">
              Varian aktif: {activeTier.name}
            </p>
          )}
        </div>

        {/* 1. Pilih Jadwal Keberangkatan */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide mb-2 flex items-center justify-between">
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
                const isPast = s.isPastCutoff && !s.allowLastMinute;
                const disabled = isFull || isPast;

                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedScheduleId(s.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between text-xs cursor-pointer ${
                      isSelected
                        ? "border-primary-600 bg-primary-50/50 ring-1 ring-primary-500"
                        : disabled
                        ? "border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <svg
                          className="w-3.5 h-3.5 text-primary-600 shrink-0"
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
                      {isFull ? (
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 border border-rose-200">
                          Penuh
                        </span>
                      ) : isPast ? (
                        <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-500">
                          Lewat Batas
                        </span>
                      ) : (
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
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
                      ? "border-primary-600 bg-primary-50/50 ring-1 ring-primary-500"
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
                    <span className="font-bold text-primary-700 text-xs sm:text-sm">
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
            <span className="font-extrabold text-primary-700 text-base sm:text-lg">
              {formatIDR(totalPrice)}
            </span>
          </div>
        </div>

        {/* 5. Tombol Booking CTA */}
        <button
          type="button"
          disabled={isScheduleSoldOut || !isBookable}
          onClick={() => setModalOpen(true)}
          className="w-full btn-primary text-xs sm:text-sm font-bold py-3 rounded-xl shadow-md transition-all active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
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
            <span>Konfirmasi reservasi transparan & kuota aman</span>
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
          <span className="text-base font-extrabold text-primary-700 leading-tight block">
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
          className="btn-primary text-xs font-bold px-5 py-2.5 rounded-xl shadow-sm shrink-0 active:scale-98"
        >
          Lanjut Pemesanan →
        </button>
      </div>

      {/* ─── BOOKING NEXT-STEP MODAL (Clear Status & Real Integration) ─── */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            {/* Modal Title */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center font-bold">
                  ✓
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  Konfirmasi Rincian Reservasi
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

            {/* Selection Breakdown Summary */}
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
                  <span className="text-slate-500 block text-[11px]">Estimasi Total:</span>
                  <span className="font-extrabold text-primary-700">{formatIDR(totalPrice)}</span>
                </div>
              </div>
            </div>

            {/* Informational Status Card (Honest & Transparent) */}
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200/80 text-xs text-sky-900 leading-relaxed">
              <p className="font-bold flex items-center gap-1.5 mb-1 text-sky-950">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                Tahap Pemesanan Langsung
              </p>
              <p className="text-[11px]">
                Untuk memberikan layanan terbaik dan mengonfirmasi ketersediaan kuota secara instan, Anda akan langsung dihubungkan dengan Admin Reservasi Banyuwangi Trip via WhatsApp dengan rincian yang sudah Anda tentukan.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={handleProceedWhatsApp}
                className="flex-1 btn-primary text-xs sm:text-sm font-bold py-2.5 rounded-xl shadow-sm flex items-center justify-center gap-2 cursor-pointer bg-emerald-600 hover:bg-emerald-700 active:scale-98"
              >
                <span>Lanjutkan via WhatsApp Resmi</span>
                <span>→</span>
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn-secondary text-xs sm:text-sm font-semibold py-2.5 px-4 rounded-xl cursor-pointer"
              >
                Pilih Ulang
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
