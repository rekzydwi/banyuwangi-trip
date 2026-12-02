"use client";

import { useState, type ChangeEvent } from "react";
import {
  type AdminRefundRecord,
  REFUND_STATUS_BADGE,
  formatDateTimeID,
  formatRupiah,
  toNumericAmount,
} from "./refund-types";

const MAX_PROOF_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_PROOF_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

function buildApiErrorMessage(data: { error?: string; details?: Record<string, string[]> }, fallback: string): string {
  let msg = data.error || fallback;
  if (data.details && typeof data.details === "object") {
    const detailMsgs = Object.values(data.details).flat().filter(Boolean);
    if (detailMsgs.length > 0) {
      msg += `: ${detailMsgs.join(", ")}`;
    }
  }
  return msg;
}

// =============================================================================
// 1. Detail Modal
// =============================================================================

interface RefundDetailModalProps {
  refund: AdminRefundRecord | null;
  onClose: () => void;
  onOpenApprove: (refund: AdminRefundRecord) => void;
  onOpenReject: (refund: AdminRefundRecord) => void;
  onOpenProcess: (refund: AdminRefundRecord) => void;
}

export function RefundDetailModal({
  refund,
  onClose,
  onOpenApprove,
  onOpenReject,
  onOpenProcess,
}: RefundDetailModalProps) {
  if (!refund) return null;

  const badge = REFUND_STATUS_BADGE[refund.status];
  const hasBankAccount = Boolean(
    refund.bankName && refund.accountNumber && refund.accountHolderName
  );
  const buyerName = refund.booking.buyer?.name || refund.booking.customerName;
  const buyerEmail = refund.booking.buyer?.email || refund.booking.customerEmail;
  const buyerPhone = refund.booking.customerPhone || refund.booking.buyer?.phone;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail Refund #${refund.booking.orderNumber}`}
    >
      <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 my-8 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/80 rounded-t-2xl shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                Detail Refund #{refund.booking.orderNumber}
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClassName}`} />
                {badge.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Diajukan pada {formatDateTimeID(refund.requestedAt)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail refund"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {/* Grid Booking & Buyer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Informasi Booking */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                Informasi Booking
              </p>
              <div className="space-y-1.5 text-slate-700">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Nomor Pesanan</span>
                  <span className="font-mono font-bold text-slate-900">
                    #{refund.booking.orderNumber}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Paket Trip</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {refund.booking.trip?.title || refund.booking.tripTitleSnapshot}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Keberangkatan</span>
                  <span className="font-medium text-slate-800 text-right">
                    {formatDateTimeID(refund.booking.departureDateSnapshot)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Status Booking</span>
                  <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 font-bold text-[10px]">
                    {refund.booking.status}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Jumlah Peserta</span>
                  <span className="font-semibold text-slate-900">
                    {refund.booking.totalParticipants} Peserta
                  </span>
                </div>
              </div>
            </div>

            {/* Informasi Buyer */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                Informasi Buyer
              </p>
              <div className="space-y-2 text-slate-700">
                <div>
                  <span className="text-slate-400 block text-[10px]">Nama Pemesan / Buyer</span>
                  <span className="font-bold text-slate-900">{buyerName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Email</span>
                  <span className="font-medium text-slate-800 break-all">{buyerEmail}</span>
                </div>
                {buyerPhone && (
                  <div>
                    <span className="text-slate-400 block text-[10px]">Kontak / Telepon</span>
                    <span className="font-mono font-semibold text-slate-900">{buyerPhone}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Informasi Refund */}
          <div className="p-4 rounded-xl bg-sky-50/50 border border-sky-200/80 space-y-3">
            <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Rincian Pengajuan Refund
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-white border border-slate-200">
                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                  Nominal Diajukan
                </span>
                <span className="text-sm font-extrabold text-slate-900 mt-0.5 block">
                  {formatRupiah(refund.requestedAmount)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-white border border-slate-200">
                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                  Nominal Disetujui
                </span>
                <span className="text-sm font-extrabold text-sky-700 mt-0.5 block">
                  {refund.approvedAmount !== null ? formatRupiah(refund.approvedAmount) : "-"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-white border border-slate-200">
                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                  Nominal Dicairkan
                </span>
                <span className="text-sm font-extrabold text-emerald-700 mt-0.5 block">
                  {refund.processedAmount !== null ? formatRupiah(refund.processedAmount) : "-"}
                </span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div>
                <span className="text-slate-500 font-semibold block text-[11px]">
                  Alasan Pembatalan / Pengajuan:
                </span>
                <p className="mt-1 p-2.5 rounded-lg bg-white border border-slate-200 text-slate-800 whitespace-pre-wrap">
                  {refund.reason}
                </p>
              </div>

              {refund.status === "REJECTED" && refund.rejectionReason && (
                <div>
                  <span className="text-rose-700 font-bold block text-[11px]">
                    Alasan Penolakan:
                  </span>
                  <p className="mt-1 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 whitespace-pre-wrap">
                    {refund.rejectionReason}
                  </p>
                </div>
              )}

              {refund.adminNotes && (
                <div>
                  <span className="text-slate-500 font-semibold block text-[11px]">
                    Catatan Internal Admin:
                  </span>
                  <p className="mt-1 p-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 whitespace-pre-wrap">
                    {refund.adminNotes}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Informasi Rekening Tujuan */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Rekening Tujuan Transfer
            </p>
            {hasBankAccount ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-slate-700">
                <div>
                  <span className="text-[10px] text-slate-400 block">Nama Bank</span>
                  <span className="font-bold text-slate-900">{refund.bankName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Nomor Rekening</span>
                  <span className="font-mono font-bold text-slate-900">
                    {refund.accountNumber}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Nama Pemilik Rekening</span>
                  <span className="font-bold text-slate-900">{refund.accountHolderName}</span>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                Informasi rekening tujuan transfer belum dilengkapi oleh pembeli. Pencairan dana tidak dapat diselesaikan sebelum data rekening tersedia.
              </div>
            )}
          </div>

          {/* Bukti Transfer (Jika tersedia / PROCESSED) */}
          {refund.transferProofUrl && (
            <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-emerald-950 uppercase tracking-wider text-[11px]">
                  Bukti Transfer Pencairan
                </p>
                <a
                  href={refund.transferProofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-bold text-sky-700 hover:underline"
                >
                  Buka Gambar Ukuran Penuh ↗
                </a>
              </div>
              <div className="rounded-xl overflow-hidden border border-emerald-200 bg-white max-w-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={refund.transferProofUrl}
                  alt={`Bukti transfer refund #${refund.booking.orderNumber}`}
                  className="w-full max-h-64 object-contain bg-slate-50"
                />
              </div>
            </div>
          )}

          {/* Audit Trail */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Audit Trail Tindakan
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-700">
              <div>
                <span className="text-[10px] text-slate-400 block">Waktu Pengajuan</span>
                <p className="font-semibold text-slate-900">
                  {formatDateTimeID(refund.requestedAt)}
                </p>
                {refund.requestedBy && (
                  <p className="text-[11px] text-slate-500">
                    Oleh {refund.requestedBy.name} ({refund.requestedBy.email})
                  </p>
                )}
              </div>

              {refund.approvedAt && (
                <div>
                  <span className="text-[10px] text-slate-400 block">Disetujui Oleh</span>
                  <p className="font-semibold text-sky-800">
                    {refund.approvedBy?.name || "-"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatDateTimeID(refund.approvedAt)}
                  </p>
                </div>
              )}

              {refund.rejectedAt && (
                <div>
                  <span className="text-[10px] text-slate-400 block">Ditolak Oleh</span>
                  <p className="font-semibold text-rose-800">
                    {refund.rejectedBy?.name || "-"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatDateTimeID(refund.rejectedAt)}
                  </p>
                </div>
              )}

              {refund.processedAt && (
                <div>
                  <span className="text-[10px] text-slate-400 block">Dicairkan Oleh</span>
                  <p className="font-semibold text-emerald-800">
                    {refund.processedBy?.name || "-"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatDateTimeID(refund.processedAt)}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50/80 rounded-b-2xl flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {refund.status === "REQUESTED" && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenApprove(refund)}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  Setujui Refund
                </button>
                <button
                  type="button"
                  onClick={() => onOpenReject(refund)}
                  className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer"
                >
                  Tolak Refund
                </button>
              </>
            )}

            {refund.status === "APPROVED" && (
              <button
                type="button"
                onClick={() => onOpenProcess(refund)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                Proses Pencairan
              </button>
            )}

            {(refund.status === "PROCESSED" || refund.status === "REJECTED") && (
              <span className="text-[11px] font-medium text-slate-500">
                Pengajuan refund sudah berada pada status akhir ({refund.status}).
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 2. Approve Modal (Hanya Status REQUESTED)
// =============================================================================

interface RefundApproveModalProps {
  refund: AdminRefundRecord | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onConflictRefresh: () => void;
}

export function RefundApproveModal({
  refund,
  onClose,
  onSuccess,
  onConflictRefresh,
}: RefundApproveModalProps) {
  const requestedVal = refund ? toNumericAmount(refund.requestedAmount) : 0;
  const [approvedAmountInput, setApprovedAmountInput] = useState(
    refund ? String(Math.round(requestedVal)) : ""
  );
  const [adminNotes, setAdminNotes] = useState(refund?.adminNotes || "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!refund || refund.status !== "REQUESTED") return null;

  const parsedAmount = Number(approvedAmountInput);
  const isValidAmount =
    Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= requestedVal;
  const isPartial =
    Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount < requestedVal;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!refund || submitting) return;

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg("Nominal yang disetujui harus lebih dari Rp 0.");
      return;
    }
    if (parsedAmount > requestedVal) {
      setErrorMsg(
        `Nominal disetujui tidak boleh melebihi nominal pengajuan (${formatRupiah(requestedVal)}).`
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/admin/refunds/${refund.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approvedAmount: Math.round(parsedAmount),
          adminNotes: adminNotes.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = buildApiErrorMessage(data, "Gagal menyetujui pengajuan refund.");
        if (res.status === 409) {
          onConflictRefresh();
        }
        throw new Error(msg);
      }

      onSuccess(
        data.message ||
          `Pengajuan refund #${refund.booking.orderNumber} berhasil disetujui.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Terjadi kesalahan saat menyetujui refund."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Setujui Refund #${refund.booking.orderNumber}`}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 my-8 flex flex-col max-h-[90vh]"
      >
        <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 rounded-t-2xl">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Setujui Pengajuan Refund
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pesanan #{refund.booking.orderNumber} — {refund.booking.customerName}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium">
              {errorMsg}
            </div>
          )}

          {/* Ringkasan Pengajuan & Rekening */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-500">Nominal Pengajuan</span>
              <span className="font-extrabold text-slate-900">
                {formatRupiah(requestedVal)}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Ringkasan Rekening Tujuan
              </span>
              {refund.bankName && refund.accountNumber && refund.accountHolderName ? (
                <p className="mt-1 font-semibold text-slate-800">
                  {refund.bankName} — <span className="font-mono">{refund.accountNumber}</span>{" "}
                  (a.n {refund.accountHolderName})
                </p>
              ) : (
                <p className="mt-1 text-amber-700 font-medium">
                  Rekening belum diisi oleh buyer (pencairan nanti memerlukan rekening lengkap).
                </p>
              )}
            </div>
          </div>

          {/* Input Nominal Disetujui */}
          <div className="space-y-1.5">
            <label
              htmlFor="approve-amount-input"
              className="block font-bold text-slate-700"
            >
              Nominal yang Disetujui (IDR)
            </label>
            <input
              id="approve-amount-input"
              type="number"
              min={1}
              max={requestedVal}
              step={1}
              required
              disabled={submitting}
              value={approvedAmountInput}
              onChange={(e) => setApprovedAmountInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-sky-500 bg-white"
            />
            <p className="text-[11px] text-slate-500">
              Maksimum yang dapat disetujui: {formatRupiah(requestedVal)}. Anda dapat memasukkan nominal lebih kecil untuk persetujuan parsial.
            </p>
          </div>

          {isPartial && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900">
              <p className="font-bold">Peringatan Persetujuan Parsial</p>
              <p className="mt-0.5 text-[11px]">
                Nominal yang disetujui ({formatRupiah(parsedAmount)}) lebih kecil dari nominal pengajuan ({formatRupiah(requestedVal)}). Pastikan catatan admin menjelaskan alasan penyesuaian.
              </p>
            </div>
          )}

          {/* Admin Notes */}
          <div className="space-y-1.5">
            <label
              htmlFor="approve-admin-notes"
              className="block font-bold text-slate-700"
            >
              Catatan Admin (Opsional)
            </label>
            <textarea
              id="approve-admin-notes"
              rows={3}
              maxLength={1000}
              disabled={submitting}
              placeholder="Catatan verifikasi atau dasar penyesuaian nominal..."
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-sky-500 bg-white"
            />
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50/80 rounded-b-2xl flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !isValidAmount}
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            {submitting ? "Menyimpan..." : "Konfirmasi Persetujuan"}
          </button>
        </div>
      </form>
    </div>
  );
}

// =============================================================================
// 3. Reject Modal (Hanya Status REQUESTED)
// =============================================================================

interface RefundRejectModalProps {
  refund: AdminRefundRecord | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onConflictRefresh: () => void;
}

export function RefundRejectModal({
  refund,
  onClose,
  onSuccess,
  onConflictRefresh,
}: RefundRejectModalProps) {
  const [rejectionReason, setRejectionReason] = useState("");
  const [adminNotes, setAdminNotes] = useState(refund?.adminNotes || "");
  const [confirmedReject, setConfirmedReject] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!refund || refund.status !== "REQUESTED") return null;

  const trimmedReason = rejectionReason.trim();
  const isReasonValid = trimmedReason.length >= 5;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!refund || submitting) return;

    if (!isReasonValid) {
      setErrorMsg("Alasan penolakan wajib diisi minimal 5 karakter.");
      return;
    }
    if (!confirmedReject) {
      setErrorMsg("Silakan centang konfirmasi penolakan pengajuan refund.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/admin/refunds/${refund.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rejectionReason: trimmedReason,
          adminNotes: adminNotes.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = buildApiErrorMessage(data, "Gagal menolak pengajuan refund.");
        if (res.status === 409) {
          onConflictRefresh();
        }
        throw new Error(msg);
      }

      onSuccess(
        data.message ||
          `Pengajuan refund #${refund.booking.orderNumber} telah ditolak. Status pemesanan tetap CANCELLED dan kuota tidak dikembalikan.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Terjadi kesalahan saat menolak refund."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Tolak Refund #${refund.booking.orderNumber}`}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 my-8 flex flex-col max-h-[90vh]"
      >
        <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-rose-50/70 rounded-t-2xl">
          <div>
            <h3 className="text-base font-extrabold text-rose-950">
              Tolak Pengajuan Refund
            </h3>
            <p className="text-xs text-rose-700 mt-0.5">
              Pesanan #{refund.booking.orderNumber} — {refund.booking.customerName}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Paket Trip</span>
              <span className="font-semibold text-slate-900">
                {refund.booking.trip?.title || refund.booking.tripTitleSnapshot}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Nominal Diajukan</span>
              <span className="font-extrabold text-slate-900">
                {formatRupiah(refund.requestedAmount)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reject-reason-input"
              className="block font-bold text-slate-700"
            >
              Alasan Penolakan (Wajib, minimal 5 karakter)
            </label>
            <textarea
              id="reject-reason-input"
              rows={3}
              required
              minLength={5}
              maxLength={1000}
              disabled={submitting}
              placeholder="Jelaskan alasan penolakan pengajuan refund sesuai kebijakan..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-rose-500 bg-white"
            />
            <p className="text-[11px] text-slate-500">
              Panjang karakter valid saat ini: {trimmedReason.length}/5 minimum.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reject-admin-notes"
              className="block font-bold text-slate-700"
            >
              Catatan Internal Admin (Opsional)
            </label>
            <textarea
              id="reject-admin-notes"
              rows={2}
              maxLength={1000}
              disabled={submitting}
              placeholder="Catatan tambahan untuk dokumentasi tim internal..."
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-sky-500 bg-white"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-2">
            <p className="font-bold text-[11px]">Konsekuensi Penolakan Refund:</p>
            <p className="text-[11px]">
              Status booking akan tetap <strong>CANCELLED</strong> dan kuota peserta tidak akan dikembalikan ke jadwal. Tindakan ini bersifat final.
            </p>
            <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmedReject}
                disabled={submitting}
                onChange={(e) => setConfirmedReject(e.target.checked)}
                className="mt-0.5 rounded border-amber-400 text-rose-600 focus:ring-rose-500"
              />
              <span className="text-[11px] font-semibold text-amber-950">
                Saya mengonfirmasi penolakan pengajuan refund ini beserta alasan di atas.
              </span>
            </label>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50/80 rounded-b-2xl flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !isReasonValid || !confirmedReject}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            {submitting ? "Memproses..." : "Konfirmasi Penolakan"}
          </button>
        </div>
      </form>
    </div>
  );
}

// =============================================================================
// 4. Process / Disbursement Modal (Hanya Status APPROVED)
// =============================================================================

interface RefundProcessModalProps {
  refund: AdminRefundRecord | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onConflictRefresh: () => void;
}

export function RefundProcessModal({
  refund,
  onClose,
  onSuccess,
  onConflictRefresh,
}: RefundProcessModalProps) {
  const approvedVal = refund
    ? toNumericAmount(refund.approvedAmount ?? refund.requestedAmount)
    : 0;

  const [processedAmountInput, setProcessedAmountInput] = useState(
    refund ? String(Math.round(approvedVal)) : ""
  );
  const [adminNotes, setAdminNotes] = useState(refund?.adminNotes || "");
  const [uploadedProofUrl, setUploadedProofUrl] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [confirmTransfer, setConfirmTransfer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!refund || refund.status !== "APPROVED") return null;

  const hasBankAccount = Boolean(
    refund.bankName && refund.accountNumber && refund.accountHolderName
  );
  const parsedAmount = Number(processedAmountInput);
  const isAmountValid =
    Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= approvedVal;

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || uploading || submitting) return;

    setUploadError(null);
    setErrorMsg(null);

    if (!ALLOWED_PROOF_TYPES.includes(file.type)) {
      setUploadError(
        "Format file tidak didukung. Harap pilih gambar JPG, JPEG, PNG, atau WebP."
      );
      e.target.value = "";
      return;
    }

    if (file.size === 0) {
      setUploadError("Ukuran file tidak boleh 0 bytes.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_PROOF_SIZE_BYTES) {
      setUploadError(
        `Ukuran file terlalu besar (${(file.size / 1024 / 1024).toFixed(2)} MB). Maksimum 5 MB.`
      );
      e.target.value = "";
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/refunds/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengunggah bukti transfer.");
      }

      const returnedUrl = data?.data?.url;
      if (typeof returnedUrl !== "string" || !returnedUrl.startsWith("https://")) {
        throw new Error("Server tidak mengembalikan URL HTTPS bukti transfer yang valid.");
      }

      setUploadedProofUrl(returnedUrl);
      setUploadedFileName(file.name);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengunggah bukti."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!refund || submitting || uploading) return;

    if (!hasBankAccount) {
      setErrorMsg("Informasi rekening tujuan transfer belum dilengkapi oleh buyer.");
      return;
    }
    if (!uploadedProofUrl) {
      setErrorMsg("Harap unggah bukti transfer terlebih dahulu.");
      return;
    }
    if (!isAmountValid) {
      setErrorMsg(
        `Nominal pencairan harus antara Rp 1 hingga ${formatRupiah(approvedVal)}.`
      );
      return;
    }
    if (!confirmTransfer) {
      setErrorMsg("Silakan centang konfirmasi bahwa transfer manual telah dilakukan.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/admin/refunds/${refund.id}/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          processedAmount: Math.round(parsedAmount),
          transferProofUrl: uploadedProofUrl,
          confirmTransfer: true,
          adminNotes: adminNotes.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = buildApiErrorMessage(data, "Gagal memproses pencairan refund.");
        if (res.status === 409) {
          onConflictRefresh();
        }
        throw new Error(msg);
      }

      onSuccess(
        data.message ||
          `Pencairan refund #${refund.booking.orderNumber} berhasil dikonfirmasi sebagai PROCESSED.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memproses pencairan."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Proses Pencairan Refund #${refund.booking.orderNumber}`}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 my-8 flex flex-col max-h-[90vh]"
      >
        <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-emerald-50/70 rounded-t-2xl">
          <div>
            <h3 className="text-base font-extrabold text-emerald-950">
              Konfirmasi Pencairan Refund
            </h3>
            <p className="text-xs text-emerald-700 mt-0.5">
              Pesanan #{refund.booking.orderNumber} — {refund.booking.customerName}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting || uploading}
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium">
              {errorMsg}
            </div>
          )}

          {/* Rekening Tujuan & Nominal Disetujui */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Nominal Disetujui</span>
              <span className="text-sm font-extrabold text-sky-700">
                {formatRupiah(approvedVal)}
              </span>
            </div>

            <div className="pt-2.5 border-t border-slate-200">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Rekening Tujuan Transfer
              </span>
              {hasBankAccount ? (
                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
                  <p className="font-bold text-slate-900">{refund.bankName}</p>
                  <p className="font-mono text-sm font-extrabold text-slate-900">
                    {refund.accountNumber}
                  </p>
                  <p className="text-slate-600">a.n {refund.accountHolderName}</p>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-medium">
                  Rekening tujuan belum dilengkapi oleh pembeli. Pencairan tidak dapat diproses sebelum buyer mengisi data rekening.
                </div>
              )}
            </div>
          </div>

          {/* Nominal Pencairan */}
          <div className="space-y-1.5">
            <label
              htmlFor="process-amount-input"
              className="block font-bold text-slate-700"
            >
              Nominal yang Dicairkan (IDR)
            </label>
            <input
              id="process-amount-input"
              type="number"
              min={1}
              max={approvedVal}
              step={1}
              required
              disabled={submitting}
              value={processedAmountInput}
              onChange={(e) => setProcessedAmountInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-emerald-500 bg-white"
            />
            <p className="text-[11px] text-slate-500">
              Tidak boleh melebihi nominal yang disetujui ({formatRupiah(approvedVal)}).
            </p>
          </div>

          {/* Upload Bukti Transfer via Cloudinary Endpoint */}
          <div className="space-y-2">
            <label
              htmlFor="process-proof-file"
              className="block font-bold text-slate-700"
            >
              Upload Bukti Transfer (JPG, PNG, WebP — Maks. 5 MB)
            </label>

            <div className="p-4 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <input
                  id="process-proof-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading || submitting}
                  onChange={handleFileChange}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-sky-600 file:text-white hover:file:bg-sky-700 cursor-pointer disabled:opacity-50"
                />
              </div>

              {uploading && (
                <div className="flex items-center gap-2 text-sky-700 font-semibold">
                  <div className="w-4 h-4 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
                  <span>Mengunggah bukti transfer ke Cloudinary...</span>
                </div>
              )}

              {uploadError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-medium">
                  {uploadError}
                </div>
              )}

              {uploadedProofUrl && !uploading && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2 text-emerald-800 font-semibold">
                    <span>✓ Bukti terunggah: {uploadedFileName || "Bukti Transfer"}</span>
                    <a
                      href={uploadedProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-700 hover:underline shrink-0"
                    >
                      Lihat Penuh ↗
                    </a>
                  </div>
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-white max-w-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={uploadedProofUrl}
                      alt="Preview bukti transfer refund"
                      className="w-full max-h-48 object-contain bg-slate-50"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Admin Notes */}
          <div className="space-y-1.5">
            <label
              htmlFor="process-admin-notes"
              className="block font-bold text-slate-700"
            >
              Catatan Admin (Opsional)
            </label>
            <textarea
              id="process-admin-notes"
              rows={2}
              maxLength={1000}
              disabled={submitting}
              placeholder="Nomor referensi bank atau catatan pencairan..."
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-sky-500 bg-white"
            />
          </div>

          {/* Peringatan & Checkbox Konfirmasi */}
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2">
            <p className="font-bold text-[11px]">
              Peringatan Finalisasi Pencairan
            </p>
            <p className="text-[11px] text-amber-900">
              Menekan tombol konfirmasi akan mengubah status pengajuan secara permanen menjadi{" "}
              <strong>PROCESSED</strong>. Mengunggah bukti saja belum menyelesaikan pencairan.
            </p>
            <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmTransfer}
                disabled={submitting}
                onChange={(e) => setConfirmTransfer(e.target.checked)}
                className="mt-0.5 rounded border-amber-400 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-[11px] font-semibold">
                Saya mengonfirmasi bahwa transfer manual ke rekening tujuan di atas benar-benar telah dilakukan.
              </span>
            </label>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50/80 rounded-b-2xl flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting || uploading}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={
              submitting ||
              uploading ||
              !hasBankAccount ||
              !uploadedProofUrl ||
              !isAmountValid ||
              !confirmTransfer
            }
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            {submitting ? "Memproses Pencairan..." : "Konfirmasi Pencairan"}
          </button>
        </div>
      </form>
    </div>
  );
}
