import { z } from "zod";

// =============================================================================
// Shared helpers
// =============================================================================

const cuidSchema = z.string().cuid({ message: "ID tidak valid" });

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

export const TripCreateSchema = z.object({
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

  seoTitle: z.string().max(70).optional().or(z.literal("")),
  seoDescription: z.string().max(300).optional().or(z.literal("")),
});

export const TripUpdateSchema = TripCreateSchema.partial().omit({ slug: true });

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
  returnDate: z.coerce.date().optional(),
  maxQuota: positiveInt,
  bookingCutoffAt: z.coerce.date({ message: "Batas akhir reservasi wajib diisi" }),
  allowLastMinute: z.boolean().default(false),
  requiresApprovalIfLastMinute: z.boolean().default(true),
  status: z.enum(["OPEN", "CLOSED"]).default("OPEN"),
  notes: z.string().optional().or(z.literal("")),
  // Package tier overrides for this schedule
  packages: z.array(z.object({
    packageTierId: cuidSchema,
    priceOverride: z.coerce.number().positive().optional(),
    isAvailable: z.boolean().default(true),
  })).optional(),
});

export const TripScheduleUpdateSchema = TripScheduleCreateSchema
  .partial()
  .omit({ tripId: true });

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
export type TripBookingCreateInput = z.infer<typeof TripBookingCreateSchema>;
export type TripBookingCancelInput = z.infer<typeof TripBookingCancelSchema>;
export type TripBookingApprovalInput = z.infer<typeof TripBookingApprovalSchema>;
