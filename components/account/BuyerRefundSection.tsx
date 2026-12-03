"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatIDR } from "@/lib/currency";

export type BuyerRefundStatus =
  | "REQUESTED"
  | "APPROVED"
  | "PROCESSED"
  | "REJECTED";

export interface BuyerRefundDetail {
  id: string;
  status: BuyerRefundStatus;
  requestedAmount: number | string;
  approvedAmount: number | string | null;
  processedAmount: number | string | null;
  reason: string;
  rejectionReason: string | null;
  requestedAt: string;
  approvedAt: string | null;
  rejectedAt: string | null;
  processedAt: string | null;
  transferProofUrl: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountHolderName: string | null;
}

export const BUYER_REFUND_STATUS_META: Record<
  BuyerRefundStatus,
  {
    label: string;
    description: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  REQUESTED: {
    label: "Menunggu persetujuan admin",
    description:
      "Pengajuan pengembalian dana Anda sedang ditinjau oleh tim admin.",
    badgeClass: "bg-amber-50 text-amber-800 border border-amber-200",
    dotClass: "bg-amber-500",
  },
  APPROVED: {
    label: "Refund disetujui, menunggu proses pencairan",
    description:
      "Nominal pengembalian dana telah disetujui dan sedang dijadwalkan untuk transfer.",
    badgeClass: "bg-sky-50 text-sky-800 border border-sky-200",
    dotClass: "bg-sky-500",
  },
  PROCESSED: {
    label: "Refund telah diproses admin",
    description:
      "Dana pengembalian telah ditransfer ke rekening tujuan yang terdaftar.",
    badgeClass: "bg-emerald-50 text-emerald-800 border border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  REJECTED: {
    label: "Pengajuan refund ditolak",
    description:
      "Pengajuan pengembalian dana tidak disetujui sesuai kebijakan yang berlaku.",
    badgeClass: "bg-rose-50 text-rose-800 border border-rose-200",
    dotClass: "bg-rose-500",
  },
};

export function canEditRefundBankAccount(status: BuyerRefundStatus): boolean {
  return status === "REQUESTED" || status === "APPROVED";
}

export function validateBankAccountFields(input: {
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}): {
  valid: boolean;
  errors: Partial<Record<"bankName" | "accountNumber" | "accountHolderName", string>>;
} {
  const errors: Partial<
    Record<"bankName" | "accountNumber" | "accountHolderName", string>
  > = {};

  const bankName = input.bankName.trim();
  const accountNumber = input.accountNumber.trim();
  const accountHolderName = input.accountHolderName.trim();

  if (bankName.length < 2) {
    errors.bankName = "Nama bank minimal 2 karakter.";
  } else if (bankName.length > 50) {
    errors.bankName = "Nama bank maksimal 50 karakter.";
  }

  if (accountNumber.length < 5) {
    errors.accountNumber = "Nomor rekening minimal 5 digit.";
  } else if (accountNumber.length > 30) {
    errors.accountNumber = "Nomor rekening maksimal 30 karakter.";
  } else if (!/^[0-9\-]+$/.test(accountNumber)) {
    errors.accountNumber = "Nomor rekening hanya boleh berisi angka dan strip (-).";
  }

  if (accountHolderName.length < 2) {
    errors.accountHolderName = "Nama pemilik rekening minimal 2 karakter.";
  } else if (accountHolderName.length > 100) {
    errors.accountHolderName = "Nama pemilik rekening maksimal 100 karakter.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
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

interface BuyerRefundCardProps {
  orderNumber: string;
  refund: BuyerRefundDetail;
  onRefreshBookings: () => Promise<void> | void;
}

function BuyerRefundCard({
  orderNumber,
  refund,
  onRefreshBookings,
}: BuyerRefundCardProps) {
  const router = useRouter();
  const meta =
    BUYER_REFUND_STATUS_META[refund.status] || BUYER_REFUND_STATUS_META.REQUESTED;

  const hasSavedBank = Boolean(
    refund.bankName && refund.accountNumber && refund.accountHolderName
  );
  const editable = canEditRefundBankAccount(refund.status);

  // Buka formulir otomatis hanya bila rekening belum lengkap pada status REQUESTED
  const [isEditingBank, setIsEditingBank] = useState<boolean>(
    editable && !hasSavedBank && refund.status === "REQUESTED"
  );
  const [bankName, setBankName] = useState<string>(refund.bankName || "");
  const [accountNumber, setAccountNumber] = useState<string>(
    refund.accountNumber || ""
  );
  const [accountHolderName, setAccountHolderName] = useState<string>(
    refund.accountHolderName || ""
  );
  const [confirmResetApproval, setConfirmResetApproval] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"bankName" | "accountNumber" | "accountHolderName", string>>
  >({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const openEditForm = () => {
    setBankName(refund.bankName || "");
    setAccountNumber(refund.accountNumber || "");
    setAccountHolderName(refund.accountHolderName || "");
    setConfirmResetApproval(false);
    setFieldErrors({});
    setSubmitError(null);
    setSubmitSuccess(null);
    setIsEditingBank(true);
  };

  const handleSubmitBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !editable) return;

    setSubmitError(null);
    setSubmitSuccess(null);

    const validation = validateBankAccountFields({
      bankName,
      accountNumber,
      accountHolderName,
    });
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    if (refund.status === "APPROVED" && !confirmResetApproval) {
      setSubmitError(
        "Harap centang konfirmasi persetujuan ulang sebelum mengubah rekening."
      );
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch(
        `/api/trips/bookings/${orderNumber}/refund-bank-account`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            refundId: refund.id,
            bankName: bankName.trim(),
            accountNumber: accountNumber.trim(),
            accountHolderName: accountHolderName.trim(),
          }),
        }
      );

      if (res.status === 401) {
        router.replace("/login");
        return;
      }

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.data) {
        if (json?.details && typeof json.details === "object") {
          const nextFieldErrors: Partial<
            Record<"bankName" | "accountNumber" | "accountHolderName", string>
          > = {};
          const details = json.details as Record<string, string[]>;
          if (details.bankName?.[0]) nextFieldErrors.bankName = details.bankName[0];
          if (details.accountNumber?.[0]) {
            nextFieldErrors.accountNumber = details.accountNumber[0];
          }
          if (details.accountHolderName?.[0]) {
            nextFieldErrors.accountHolderName = details.accountHolderName[0];
          }
          if (Object.keys(nextFieldErrors).length > 0) {
            setFieldErrors(nextFieldErrors);
          }
        }

        if (res.status === 409) {
          await onRefreshBookings();
        }

        throw new Error(
          json?.error || "Gagal menyimpan informasi rekening bank refund."
        );
      }

      setSubmitSuccess(
        json.message || "Informasi rekening bank berhasil disimpan."
      );
      setIsEditingBank(false);
      setConfirmResetApproval(false);
      await onRefreshBookings();
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memperbarui informasi rekening."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
      {/* Header Status Refund */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Status Pengajuan Refund
          </span>
          <p className="text-[11px] text-slate-600 mt-0.5">{meta.description}</p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold self-start sm:self-center shrink-0 ${meta.badgeClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
          <span>{meta.label}</span>
        </span>
      </div>

      {/* Ringkasan Nominal Refund */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
          <span className="text-[10px] font-semibold uppercase text-slate-400 block">
            Nominal Diajukan
          </span>
          <span className="text-sm font-extrabold text-slate-900 mt-0.5 block">
            {formatIDR(refund.requestedAmount)}
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
          <span className="text-[10px] font-semibold uppercase text-slate-400 block">
            Nominal Disetujui
          </span>
          <span className="text-sm font-extrabold text-sky-700 mt-0.5 block">
            {refund.approvedAmount !== null ? formatIDR(refund.approvedAmount) : "-"}
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
          <span className="text-[10px] font-semibold uppercase text-slate-400 block">
            Nominal Diproses
          </span>
          <span className="text-sm font-extrabold text-emerald-700 mt-0.5 block">
            {refund.processedAmount !== null ? formatIDR(refund.processedAmount) : "-"}
          </span>
        </div>
      </div>

      {/* Alasan & Timeline Waktu */}
      <div className="space-y-2.5">
        <div className="p-3 rounded-lg bg-slate-50/80 border border-slate-200/70">
          <span className="text-[10px] font-bold uppercase text-slate-500 block mb-0.5">
            Alasan Pengajuan / Pembatalan
          </span>
          <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
            {refund.reason}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600">
          <div className="flex justify-between sm:block bg-slate-50/60 px-3 py-2 rounded-lg border border-slate-100">
            <span className="text-slate-400 block text-[10px]">Tanggal Pengajuan</span>
            <strong className="text-slate-800">{formatDateTimeID(refund.requestedAt)}</strong>
          </div>

          {refund.approvedAt && (
            <div className="flex justify-between sm:block bg-sky-50/60 px-3 py-2 rounded-lg border border-sky-100">
              <span className="text-sky-700 block text-[10px]">Tanggal Persetujuan</span>
              <strong className="text-sky-900">{formatDateTimeID(refund.approvedAt)}</strong>
            </div>
          )}

          {refund.status === "REJECTED" && refund.rejectedAt && (
            <div className="flex justify-between sm:block bg-rose-50/60 px-3 py-2 rounded-lg border border-rose-100">
              <span className="text-rose-700 block text-[10px]">Tanggal Penolakan</span>
              <strong className="text-rose-900">{formatDateTimeID(refund.rejectedAt)}</strong>
            </div>
          )}

          {refund.processedAt && (
            <div className="flex justify-between sm:block bg-emerald-50/60 px-3 py-2 rounded-lg border border-emerald-100">
              <span className="text-emerald-700 block text-[10px]">Tanggal Pemrosesan</span>
              <strong className="text-emerald-900">
                {formatDateTimeID(refund.processedAt)}
              </strong>
            </div>
          )}
        </div>
      </div>

      {/* Alasan Penolakan (Khusus REJECTED) */}
      {refund.status === "REJECTED" && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1">
          <span className="text-[11px] font-bold block">Alasan Penolakan:</span>
          <p className="text-xs leading-relaxed whitespace-pre-wrap">
            {refund.rejectionReason ||
              "Pengajuan refund ditolak sesuai ketentuan kebijakan Banyuwangi Trip."}
          </p>
          <p className="text-[10px] text-rose-700 pt-1">
            Informasi rekening tujuan tidak dapat diubah karena pengajuan telah ditolak.
          </p>
        </div>
      )}

      {/* Bukti Transfer Pencairan (Khusus PROCESSED) */}
      {refund.status === "PROCESSED" && (
        <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-emerald-950 block">
                Bukti Transfer Pengembalian Dana
              </span>
              <span className="text-[10px] text-emerald-800">
                Dana dicairkan sebesar{" "}
                <strong>
                  {formatIDR(
                    refund.processedAmount ?? refund.approvedAmount ?? refund.requestedAmount
                  )}
                </strong>{" "}
                pada {formatDateTimeID(refund.processedAt)}
              </span>
            </div>

            {refund.transferProofUrl && (
              <a
                href={refund.transferProofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-bold text-sky-700 hover:text-sky-800 hover:underline shrink-0"
              >
                Buka Ukuran Penuh ↗
              </a>
            )}
          </div>

          {refund.transferProofUrl ? (
            <div className="rounded-lg overflow-hidden border border-emerald-200 bg-white max-w-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={refund.transferProofUrl}
                alt={`Bukti transfer refund pesanan ${orderNumber}`}
                className="w-full max-h-56 object-contain bg-slate-50"
              />
            </div>
          ) : (
            <p className="text-[11px] text-emerald-800 italic">
              Status telah diproses, namun lampiran bukti transfer belum tersedia.
            </p>
          )}
        </div>
      )}

      {/* Feedback Banner Operasi Rekening */}
      {submitSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold">
          ✓ {submitSuccess}
        </div>
      )}

      {/* Bagian Rekening Bank Tujuan Transfer */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Rekening Tujuan Pengembalian Dana
            </span>
            {refund.status === "PROCESSED" && (
              <span className="text-[10px] text-slate-500">
                Rekening dikunci karena refund telah selesai dicairkan.
              </span>
            )}
          </div>

          {editable && !isEditingBank && (
            <button
              type="button"
              onClick={openEditForm}
              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold transition cursor-pointer"
            >
              {hasSavedBank ? "Ubah Rekening" : "Isi Rekening Tujuan"}
            </button>
          )}
        </div>

        {/* Tampilkan data rekening tersimpan bila ada */}
        {hasSavedBank ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 rounded-lg bg-white border border-slate-200 text-xs">
            <div>
              <span className="text-[10px] text-slate-400 block">Nama Bank</span>
              <strong className="text-slate-900">{refund.bankName}</strong>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Nomor Rekening</span>
              <strong className="font-mono text-slate-900 break-all">
                {refund.accountNumber}
              </strong>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Atas Nama</span>
              <strong className="text-slate-900">{refund.accountHolderName}</strong>
            </div>
          </div>
        ) : (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-medium">
            Rekening tujuan transfer belum diisi. Silakan lengkapi informasi rekening bank Anda agar admin dapat memproses pencairan dana.
          </div>
        )}

        {/* Formulir Rekening (Hanya saat status mengizinkan & dibuka) */}
        {editable && isEditingBank && (
          <form onSubmit={handleSubmitBankAccount} className="space-y-3 pt-2 border-t border-slate-200">
            {refund.status === "APPROVED" && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 space-y-2 text-[11px]">
                <p className="font-bold">Perhatian Persetujuan Ulang</p>
                <p>
                  Pengajuan refund Anda saat ini berstatus <strong>Disetujui</strong>. Jika Anda mengubah data rekening sekarang, status pengajuan akan dikembalikan ke{" "}
                  <strong>Menunggu persetujuan admin</strong> untuk verifikasi ulang sebelum dana ditransfer.
                </p>
                <label className="flex items-start gap-2 cursor-pointer select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={confirmResetApproval}
                    disabled={submitting}
                    onChange={(e) => setConfirmResetApproval(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400 text-sky-600 focus:ring-sky-500"
                  />
                  <span className="font-semibold">
                    Saya memahami perubahan rekening akan mengembalikan status refund ke verifikasi ulang admin.
                  </span>
                </label>
              </div>
            )}

            {submitError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 font-medium">
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor={`bank-name-${refund.id}`}
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Nama Bank <span className="text-rose-500">*</span>
                </label>
                <input
                  id={`bank-name-${refund.id}`}
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  disabled={submitting}
                  placeholder="Contoh: BCA, Mandiri, BRI"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-sky-500 disabled:bg-slate-100"
                />
                {fieldErrors.bankName && (
                  <p className="text-[10px] text-rose-600 mt-1 font-medium">
                    {fieldErrors.bankName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`account-number-${refund.id}`}
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Nomor Rekening <span className="text-rose-500">*</span>
                </label>
                <input
                  id={`account-number-${refund.id}`}
                  type="text"
                  required
                  minLength={5}
                  maxLength={30}
                  disabled={submitting}
                  placeholder="Hanya angka atau strip (-)"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900 focus:outline-sky-500 disabled:bg-slate-100"
                />
                {fieldErrors.accountNumber && (
                  <p className="text-[10px] text-rose-600 mt-1 font-medium">
                    {fieldErrors.accountNumber}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`account-holder-${refund.id}`}
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Nama Pemilik Rekening <span className="text-rose-500">*</span>
                </label>
                <input
                  id={`account-holder-${refund.id}`}
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  disabled={submitting}
                  placeholder="Sesuai buku tabungan"
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-sky-500 disabled:bg-slate-100"
                />
                {fieldErrors.accountHolderName && (
                  <p className="text-[10px] text-rose-600 mt-1 font-medium">
                    {fieldErrors.accountHolderName}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {(hasSavedBank || refund.status === "APPROVED") && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setIsEditingBank(false);
                    setSubmitError(null);
                    setFieldErrors({});
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
              )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  (refund.status === "APPROVED" && !confirmResetApproval)
                }
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Menyimpan Rekening...</span>
                  </>
                ) : (
                  <span>
                    {refund.status === "APPROVED"
                      ? "Simpan & Ajukan Verifikasi Ulang"
                      : "Simpan Rekening Refund"}
                  </span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface BuyerRefundSectionProps {
  orderNumber: string;
  bookingStatus: string;
  isDeposit: boolean;
  depositAmount: number | string;
  paidAmount: number | string;
  refunds?: BuyerRefundDetail[];
  onRefreshBookings: () => Promise<void> | void;
}

export function BuyerRefundSection({
  orderNumber,
  bookingStatus,
  isDeposit,
  depositAmount,
  paidAmount,
  refunds = [],
  onRefreshBookings,
}: BuyerRefundSectionProps) {
  if (refunds.length === 0) {
    if (bookingStatus !== "CANCELLED") {
      return null;
    }

    const paid = Number(paidAmount) || 0;
    const dp = Number(depositAmount) || 0;

    let emptyRefundMessage =
      "Belum ada pengajuan pengembalian dana untuk pesanan yang dibatalkan ini.";
    if (paid <= 0) {
      emptyRefundMessage =
        "Pesanan ini dibatalkan sebelum ada pembayaran yang terkonfirmasi, sehingga tidak ada pengajuan pengembalian dana.";
    } else if (isDeposit && paid <= dp) {
      emptyRefundMessage =
        "Sesuai kebijakan pemesanan Banyuwangi Trip, pembayaran uang muka (DP) bersifat non-refundable sehingga tidak terdapat pengajuan refund.";
    }

    return (
      <div className="bg-slate-100/90 border border-slate-200 p-3.5 rounded-xl space-y-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
          Informasi Pengembalian Dana (Refund)
        </span>
        <p className="text-[11px] text-slate-600 leading-relaxed">
          {emptyRefundMessage}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center justify-between">
        <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px] block">
          Pelacakan Pengembalian Dana ({refunds.length} Pengajuan)
        </span>
      </div>

      <div className="space-y-3">
        {refunds.map((refund) => (
          <BuyerRefundCard
            key={refund.id}
            orderNumber={orderNumber}
            refund={refund}
            onRefreshBookings={onRefreshBookings}
          />
        ))}
      </div>
    </div>
  );
}
