import type {
  Property,
  PropertyImage,
  Room,
  RoomImage,
  PropertyStatus,
  BookingStatus,
  Role,
  Trip,
  TripImage,
  TripItineraryItem,
  TripPackageTier,
  TripSchedule,
  TripSchedulePackage,
  TripBooking,
  TripBookingItem,
  TripPayment,
  TripRefund,
  TripStatus,
  TripScheduleStatus,
  TripBookingStatus,
  TripBookingPaymentStatus,
  TripBookingApproval,
  TripPaymentStatus,
  TripPaymentPurpose,
  TripRefundStatus,
  PricingType,
} from "@prisma/client";

export type {
  Property,
  PropertyImage,
  Room,
  RoomImage,
  PropertyStatus,
  BookingStatus,
  Role,
  Trip,
  TripImage,
  TripItineraryItem,
  TripPackageTier,
  TripSchedule,
  TripSchedulePackage,
  TripBooking,
  TripBookingItem,
  TripPayment,
  TripRefund,
  TripStatus,
  TripScheduleStatus,
  TripBookingStatus,
  TripBookingPaymentStatus,
  TripBookingApproval,
  TripPaymentStatus,
  TripPaymentPurpose,
  TripRefundStatus,
  PricingType,
};

export interface UserSession {
  id: string;
  email: string;
  name: string;
  role: Role;
  isSuspended: boolean;
  phone?: string | null;
  profileImage?: string | null;
}

export interface MidtransCustomer {
  first_name?: string;
  last_name?: string;
  email: string;
  phone?: string;
}

export interface MidtransItemDetail {
  id?: string;
  name: string;
  price: number;
  quantity: number;
}

export interface MidtransSnapResult {
  token: string;
  redirectUrl: string;
}

export interface MidtransTransactionStatus {
  transaction_id?: string;
  order_id: string;
  transaction_status?:
    | "capture"
    | "settlement"
    | "pending"
    | "deny"
    | "cancel"
    | "expire"
    | "refund"
    | "challenge"
    | "success"
    | string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  payment_type?: string;
  fraud_status?: string;
  transaction_time?: string;
  settlement_time?: string;
  va_numbers?: Array<{ bank: string; va_number: string }>;
  permata_va_number?: string;
  bill_key?: string;
  bill_code?: string;
  pdf_url?: string;
  finish_redirect_url?: string;
}

export interface PaginationInfo {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationInfo;
}

// Labels for UI
export const STATUS_TRIP_LABELS: Record<TripStatus, string> = {
  DRAFT: "Draf",
  PUBLISHED: "Dipublikasikan",
  ARCHIVED: "Diarsipkan",
};

export const STATUS_TRIP_SCHEDULE_LABELS: Record<TripScheduleStatus, string> = {
  OPEN: "Buka",
  CLOSED: "Penuh / Tutup",
  CANCELLED: "Dibatalkan",
  DEPARTED: "Berangkat",
  COMPLETED: "Selesai",
};

export const STATUS_TRIP_BOOKING_LABELS: Record<TripBookingStatus, string> = {
  PENDING_PAYMENT: "Menunggu Pembayaran",
  CONFIRMED: "Dikonfirmasi",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
  EXPIRED: "Kedaluwarsa",
};

export const STATUS_TRIP_PAYMENT_LABELS: Record<TripBookingPaymentStatus, string> = {
  UNPAID: "Belum Dibayar",
  PARTIALLY_PAID: "DP Terbayar",
  FULLY_PAID: "Lunas",
};

export const STATUS_TRIP_APPROVAL_LABELS: Record<TripBookingApproval, string> = {
  NOT_REQUIRED: "Tidak Perlu Persetujuan",
  PENDING: "Menunggu Persetujuan Admin",
  APPROVED: "Disetujui Admin",
  REJECTED: "Ditolak Admin",
};
