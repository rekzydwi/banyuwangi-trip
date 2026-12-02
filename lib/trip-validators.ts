import { z } from "zod";
import { isValidRefundProofCloudinaryUrl } from "./cloudinary";

// =============================================================================
// Shared helpers
// =============================================================================

export const cuidSchema = z.string().cuid({ message: "ID tidak valid" });

const positiveDecimal = z.coerce
  .number()
  .positive("Nilai harus lebih dari 0");

const positiveInt = z.coerce
  .number()
  .int()
  .positive("Nilai harus bilangan bulat positif");

// =============================================================================
// Trip — Admin CRUD
// =============================================================================

export const TripDepositTypeSchema = z.enum(["PERCENTAGE", "FIXED"]);
export type TripDepositType = z.infer<typeof TripDepositTypeSchema>;

const TripBaseSchemaObject = {
  title: z
    .string()
    .min(3, "Judul trip minimal 3 karakter")
    .max(200, "Judul trip maksimal 200 karakter"),
  slug: z
    .string()
    .min(3, "Slug minimal 3 karakter")
    .max(200)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug hanya huruf kecil, angka, dan strip"),
  tagline: z.string().max(300).optional().or(z.literal("")),
  description: z.string().min(20, "Deskripsi minimal 20 karakter"),
  category: z.string().min(1, "Kategori wajib diisi"),

  durationDays: positiveInt.default(1),
  durationNights: z.coerce.number().int().min(0).default(0),
  durationLabel: z.string().default("1 Hari"),

  meetingPointName: z.string().min(1, "Nama titik kumpul wajib diisi"),
  meetingPointAddress: z.string().min(1, "Alamat titik kumpul wajib diisi"),
  meetingPointLat: z.coerce.number().optional(),
  meetingPointLng: z.coerce.number().optional(),

  includes: z.array(z.string()).default([]),
  excludes: z.array(z.string()).default([]),
  highlights: z.array(z.string()).default([]),
  termsAndConditions: z.string().optional().or(z.literal("")),
  cancellationPolicy: z.string().optional().or(z.literal("")),

  coverImage: z.string().url("URL cover image tidak valid"),
  coverImagePublicId: z.string().optional(),

  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
  isFeatured: z.boolean().default(false),
  sortOrder: z.coerce.number().int().default(0),

  depositType: TripDepositTypeSchema.default("PERCENTAGE"),
  depositValue: z.coerce.number().positive("Nominal / persentase DP harus lebih dari 0").default(50),

  seoTitle: z.string().max(70).optional().or(z.literal("")),
  seoDescription: z.string().max(300).optional().or(z.literal("")),
};

function refineDepositConfig(
  data: { depositType?: TripDepositType; depositValue?: number },
  ctx: z.RefinementCtx
) {
  if (data.depositType === "PERCENTAGE" && data.depositValue !== undefined) {
    if (data.depositValue <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["depositValue"],
        message: "Persentase DP harus lebih dari 0%",
      });
    }
    if (data.depositValue > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["depositValue"],
        message: "Persentase DP maksimal 100%",
      });
    }
  } else if (data.depositType === "FIXED" && data.depositValue !== undefined) {
    if (data.depositValue <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["depositValue"],
        message: "Nominal DP harus lebih dari Rp0",
      });
    }
  }
}

export const TripCreateSchema = z.object(TripBaseSchemaObject).superRefine(refineDepositConfig);

export const TripUpdateSchema = z
  .object(TripBaseSchemaObject)
  .partial()
  .omit({ slug: true })
  .superRefine(refineDepositConfig);

// =============================================================================
// TripImage
// =============================================================================

export const TripImageSchema = z.object({
  imageUrl: z.string().url("URL gambar tidak valid"),
  publicId: z.string().optional(),
  altText: z.string().optional().or(z.literal("")),
  caption: z.string().optional().or(z.literal("")),
  sortOrder: z.coerce.number().int().default(0),
  isPrimary: z.boolean().default(false),
});

// =============================================================================
// TripItineraryItem
// =============================================================================

export const TripItineraryItemSchema = z.object({
  dayNumber: positiveInt.default(1),
  timeSlot: z.string().optional().or(z.literal("")),
  title: z.string().min(1, "Judul itinerary wajib diisi"),
  description: z.string().optional().or(z.literal("")),
  locationName: z.string().optional().or(z.literal("")),
  sortOrder: z.coerce.number().int().default(0),
});

// =============================================================================
// TripPackageTier — Admin
// =============================================================================

export const TripPackageTierCreateSchema = z.object({
  tripId: cuidSchema,
  name: z.string().min(1, "Nama paket wajib diisi").max(150),
  description: z
    .string()
    .optional()
    .nullable()
    .transform((val) => (val ? val.trim() : null)),
  pricingType: z.enum(["PER_PERSON", "PER_GROUP"]).default("PER_PERSON"),
  basePrice: positiveDecimal,
  minParticipants: positiveInt.default(1),
  maxParticipants: z
    .preprocess(
      (val) => (val === "" || val === null || val === undefined ? null : val),
      z.coerce
        .number()
        .int()
        .positive("Jumlah maksimal peserta harus bilangan bulat positif")
        .nullable()
        .optional()
    ),
  seatsPerUnit: positiveInt.default(1),
  facilities: z.array(z.string()).default([]),
  sortOrder: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
}).refine(
  (data) => {
    if (data.maxParticipants !== null && data.maxParticipants !== undefined) {
      return data.maxParticipants >= data.minParticipants;
    }
    return true;
  },
  {
    message: "Jumlah maksimal peserta tidak boleh lebih kecil dari minimal peserta",
    path: ["maxParticipants"],
  }
);

export const TripPackageTierUpdateSchema = z.object({
  name: z.string().min(1, "Nama paket wajib diisi").max(150).optional(),
  description: z
    .string()
    .optional()
    .nullable()
    .transform((val) => (val ? val.trim() : null)),
  pricingType: z.enum(["PER_PERSON", "PER_GROUP"]).optional(),
  basePrice: positiveDecimal.optional(),
  minParticipants: positiveInt.optional(),
  maxParticipants: z
    .preprocess(
      (val) => (val === "" || val === null || val === undefined ? null : val),
      z.coerce
        .number()
        .int()
        .positive("Jumlah maksimal peserta harus bilangan bulat positif")
        .nullable()
        .optional()
    ),
  seatsPerUnit: positiveInt.optional(),
  facilities: z.array(z.string()).optional(),
  sortOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
}).refine(
  (data) => {
    if (
      data.maxParticipants !== null &&
      data.maxParticipants !== undefined &&
      data.minParticipants !== undefined
    ) {
      return data.maxParticipants >= data.minParticipants;
    }
    return true;
  },
  {
    message: "Jumlah maksimal peserta tidak boleh lebih kecil dari minimal peserta",
    path: ["maxParticipants"],
  }
);

// =============================================================================
// TripSchedule — Admin
// =============================================================================

export const TripScheduleCreateSchema = z.object({
  tripId: cuidSchema,
  departureDate: z.coerce.date({ message: "Tanggal keberangkatan wajib diisi" }),
  returnDate: z.preprocess(
    (val) => (val === "" ? null : val),
    z.coerce.date().nullable().optional()
  ),
  maxQuota: positiveInt,
  bookingCutoffAt: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    z.coerce.date().optional()
  ),
  allowLastMinute: z.boolean().default(true),
  requiresApprovalIfLastMinute: z.boolean().default(true),
  status: z.enum(["OPEN", "CLOSED", "CANCELLED"]).default("OPEN"),
  notes: z.string().nullable().optional().or(z.literal("")),
  // Package tier overrides for this schedule
  packages: z.array(z.object({
    packageTierId: cuidSchema,
    priceOverride: z.coerce.number().positive().nullable().optional(),
    isAvailable: z.boolean().default(true),
  })).optional(),
});

export const TripScheduleUpdateSchema = z.object({
  departureDate: z.preprocess(
    (val) => (val === "" ? null : val),
    z.coerce.date().optional()
  ),
  returnDate: z.preprocess(
    (val) => (val === "" ? null : val),
    z.coerce.date().nullable().optional()
  ),
  maxQuota: positiveInt.optional(),
  bookingCutoffAt: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    z.coerce.date().optional()
  ),
  allowLastMinute: z.boolean().optional(),
  requiresApprovalIfLastMinute: z.boolean().optional(),
  status: z.enum(["OPEN", "CLOSED", "CANCELLED"]).optional(),
  notes: z.string().nullable().optional().or(z.literal("")),
  packages: z.array(z.object({
    packageTierId: cuidSchema,
    priceOverride: z.coerce.number().positive().nullable().optional(),
    isAvailable: z.boolean().optional(),
  })).optional(),
});

// =============================================================================
// TripBooking — Buyer checkout
// =============================================================================

export const TripBookingCreateSchema = z.object({
  tripId: cuidSchema,
  scheduleId: cuidSchema,
  // Array items karena buyer bisa pesan multiple tier sekaligus
  items: z
    .array(
      z.object({
        schedulePackageId: cuidSchema,
        quantity: positiveInt,
        participantDetails: z.any().optional(),
      })
    )
    .min(1, "Minimal 1 item pemesanan")
    .refine(
      (items) => {
        const ids = items.map((i) => i.schedulePackageId);
        return new Set(ids).size === ids.length;
      },
      {
        message:
          "Paket tier duplikat tidak diperbolehkan. Gabungkan kuantitas untuk paket yang sama.",
      }
    ),
  customerName: z
    .string()
    .min(2, "Nama pemesan minimal 2 karakter")
    .max(100),
  customerEmail: z
    .string()
    .email("Format email tidak valid"),
  customerPhone: z
    .string()
    .min(8, "Nomor HP minimal 8 digit")
    .max(20)
    .regex(/^[0-9+\-\s()]+$/, "Nomor HP tidak valid"),
  specialRequests: z
    .string()
    .max(1000, "Permintaan khusus maksimal 1000 karakter")
    .optional()
    .or(z.literal("")),
  isDeposit: z.boolean().default(false),
  idempotencyKey: z
    .string()
    .min(8, "Idempotency key minimal 8 karakter")
    .max(128, "Idempotency key maksimal 128 karakter")
    .optional(),
});

// =============================================================================
// Booking cancellation — Buyer
// =============================================================================

export const TripBookingCancelSchema = z.object({
  bookingId: cuidSchema,
  reason: z
    .string()
    .min(5, "Alasan pembatalan minimal 5 karakter")
    .max(1000),
});

// =============================================================================
// Admin approval
// =============================================================================

export const TripBookingApprovalSchema = z.object({
  bookingId: cuidSchema,
  action: z.enum(["APPROVED", "REJECTED"]),
  rejectionReason: z
    .string()
    .max(1000)
    .optional()
    .or(z.literal("")),
});

// =============================================================================
// Type exports
// =============================================================================

export type TripCreateInput = z.infer<typeof TripCreateSchema>;
export type TripUpdateInput = z.infer<typeof TripUpdateSchema>;
export type TripPackageTierCreateInput = z.infer<typeof TripPackageTierCreateSchema>;
export type TripScheduleCreateInput = z.infer<typeof TripScheduleCreateSchema>;
export type TripScheduleUpdateInput = z.infer<typeof TripScheduleUpdateSchema>;
export type TripBookingCreateInput = z.infer<typeof TripBookingCreateSchema>;
export type TripBookingCancelInput = z.infer<typeof TripBookingCancelSchema>;
export type TripBookingApprovalInput = z.infer<typeof TripBookingApprovalSchema>;

// =============================================================================
// Refund Lifecycle — Admin & Buyer Schemas
// =============================================================================

const optionalPositiveAmountSchema = (label: string) =>
  z
    .union([
      z.number({ message: `${label} harus berupa angka` }),
      z.string().trim().min(1, `${label} tidak boleh kosong`),
    ])
    .transform((val, ctx) => {
      const num = typeof val === "number" ? val : Number(val);
      if (!Number.isFinite(num)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} harus berupa angka yang valid`,
        });
        return z.NEVER;
      }
      if (num <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} harus lebih dari Rp 0`,
        });
        return z.NEVER;
      }
      return num;
    })
    .optional();

export const AdminRefundsQuerySchema = z.object({
  status: z
    .enum(["ALL", "REQUESTED", "APPROVED", "PROCESSED", "REJECTED"], {
      message:
        "Filter status tidak valid. Gunakan ALL, REQUESTED, APPROVED, PROCESSED, atau REJECTED.",
    })
    .default("ALL"),
  search: z
    .string()
    .trim()
    .max(100, "Kata kunci pencarian maksimal 100 karakter")
    .optional(),
  page: z.coerce
    .number({ message: "Halaman harus berupa angka" })
    .int("Halaman harus bilangan bulat")
    .min(1, "Halaman minimal 1")
    .default(1),
  perPage: z.coerce
    .number({ message: "Jumlah per halaman harus berupa angka" })
    .int("Jumlah per halaman harus bilangan bulat")
    .min(1, "Minimal 1 item per halaman")
    .max(100, "Maksimal 100 item per halaman")
    .default(20),
});

export const TripRefundApproveSchema = z.object({
  refundId: cuidSchema.optional(),
  approvedAmount: optionalPositiveAmountSchema("Nominal yang disetujui"),
  adminNotes: z
    .string()
    .trim()
    .max(1000, "Catatan admin maksimal 1000 karakter")
    .optional()
    .or(z.literal("")),
});

export const TripRefundRejectSchema = z.object({
  refundId: cuidSchema.optional(),
  rejectionReason: z
    .string({ message: "Alasan penolakan wajib diisi" })
    .trim()
    .min(5, "Alasan penolakan minimal 5 karakter")
    .max(1000, "Alasan penolakan maksimal 1000 karakter"),
  adminNotes: z
    .string()
    .trim()
    .max(1000, "Catatan admin maksimal 1000 karakter")
    .optional()
    .or(z.literal("")),
});

export const TripRefundProcessSchema = z.object({
  refundId: cuidSchema.optional(),
  processedAmount: optionalPositiveAmountSchema("Nominal yang diproses"),
  transferProofUrl: z
    .string({ message: "URL bukti transfer wajib diisi" })
    .trim()
    .url("URL bukti transfer tidak valid")
    .superRefine((val, ctx) => {
      const check = isValidRefundProofCloudinaryUrl(val);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.error || "URL bukti transfer tidak valid.",
        });
      }
    }),
  confirmTransfer: z
    .boolean()
    .refine((val) => val === true, {
      message: "Admin harus mengonfirmasi bahwa transfer manual telah dilakukan.",
    })
    .optional(),
  adminNotes: z
    .string()
    .trim()
    .max(1000, "Catatan admin maksimal 1000 karakter")
    .optional()
    .or(z.literal("")),
});

export const TripRefundBankAccountSchema = z.object({
  refundId: cuidSchema.optional(),
  bookingId: cuidSchema.optional(),
  bankName: z
    .string({ message: "Nama bank wajib diisi" })
    .trim()
    .min(2, "Nama bank minimal 2 karakter")
    .max(50, "Nama bank maksimal 50 karakter"),
  accountNumber: z
    .string({ message: "Nomor rekening wajib diisi" })
    .trim()
    .min(5, "Nomor rekening minimal 5 digit")
    .max(30, "Nomor rekening maksimal 30 karakter")
    .regex(/^[0-9\-]+$/, "Nomor rekening hanya boleh berisi angka dan strip"),
  accountHolderName: z
    .string({ message: "Nama pemilik rekening wajib diisi" })
    .trim()
    .min(2, "Nama pemilik rekening minimal 2 karakter")
    .max(100, "Nama pemilik rekening maksimal 100 karakter"),
});

export type AdminRefundsQueryInput = z.infer<typeof AdminRefundsQuerySchema>;
export type TripRefundApproveInput = z.infer<typeof TripRefundApproveSchema>;
export type TripRefundRejectInput = z.infer<typeof TripRefundRejectSchema>;
export type TripRefundProcessInput = z.infer<typeof TripRefundProcessSchema>;
export type TripRefundBankAccountInput = z.infer<typeof TripRefundBankAccountSchema>;
