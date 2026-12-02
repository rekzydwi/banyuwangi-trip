export type TripRefundStatusValue =
  | "REQUESTED"
  | "APPROVED"
  | "PROCESSED"
  | "REJECTED";

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
}

export interface AdminRefundRecord {
  id: string;
  bookingId: string;
  paymentId: string | null;
  requestedAmount: number | string;
  approvedAmount: number | string | null;
  processedAmount: number | string | null;
  status: TripRefundStatusValue;
  reason: string;
  adminNotes: string | null;
  rejectionReason: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountHolderName: string | null;
  transferProofUrl: string | null;
  requestedAt: string;
  approvedAt: string | null;
  rejectedAt: string | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
  booking: {
    id: string;
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    totalParticipants: number;
    totalAmount: number | string;
    paidAmount: number | string;
    status: string;
    paymentStatus: string;
    tripTitleSnapshot: string;
    departureDateSnapshot: string;
    returnDateSnapshot: string | null;
    trip?: {
      id: string;
      title: string;
      slug: string;
      coverImage: string;
    } | null;
    buyer?: {
      id: string;
      name: string;
      email: string;
      phone: string | null;
    } | null;
  };
  payment?: {
    id: string;
    midtransOrderId: string;
    amount: number | string;
    paymentMethod: string | null;
    paidAt: string | null;
  } | null;
  requestedBy?: AdminUserSummary | null;
  approvedBy?: AdminUserSummary | null;
  rejectedBy?: AdminUserSummary | null;
  processedBy?: AdminUserSummary | null;
}

export interface RefundCounts {
  all: number;
  requested: number;
  approved: number;
  processed: number;
  rejected: number;
}

export interface PaginationMeta {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

export const REFUND_STATUS_BADGE: Record<
  TripRefundStatusValue,
  {
    label: string;
    className: string;
    dotClassName: string;
  }
> = {
  REQUESTED: {
    label: "Menunggu Persetujuan",
    className: "bg-amber-50 text-amber-800 border border-amber-200",
    dotClassName: "bg-amber-500",
  },
  APPROVED: {
    label: "Disetujui",
    className: "bg-sky-50 text-sky-800 border border-sky-200",
    dotClassName: "bg-sky-500",
  },
  PROCESSED: {
    label: "Selesai Dicairkan",
    className: "bg-emerald-50 text-emerald-800 border border-emerald-200",
    dotClassName: "bg-emerald-500",
  },
  REJECTED: {
    label: "Ditolak",
    className: "bg-rose-50 text-rose-800 border border-rose-200",
    dotClassName: "bg-rose-500",
  },
};

export function formatRupiah(amount?: number | string | null): string {
  if (amount === undefined || amount === null || amount === "") return "-";
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (isNaN(num)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDateTimeID(isoString?: string | null): string {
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

export function toNumericAmount(amount?: number | string | null): number {
  if (amount === undefined || amount === null) return 0;
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  return Number.isFinite(num) ? num : 0;
}
