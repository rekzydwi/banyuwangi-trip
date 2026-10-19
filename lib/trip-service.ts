import { prisma } from "./prisma";
import { Prisma } from "@prisma/client";
import type {
  TripBookingCreateInput,
  TripBookingApprovalInput,
} from "./trip-validators";

// =============================================================================
// Helper Order Number Generator
// =============================================================================

export function generateTripOrderNumber(): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
  const randomChars = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `TRIP-${dateStr}-${randomChars}`;
}

// =============================================================================
// 1. Create Booking & Atomic Quota Reservation
// =============================================================================

export interface CreateBookingOptions {
  isDeposit?: boolean;
}

export async function createTripBooking(
  buyerId: string,
  input: TripBookingCreateInput,
  options?: CreateBookingOptions
) {
  return await prisma.$transaction(async (tx) => {
    // 1. Fetch Trip
    const trip = await tx.trip.findUnique({
      where: { id: input.tripId },
    });

    if (!trip) {
      throw new Error("Paket wisata trip tidak ditemukan");
    }

    if (trip.status !== "PUBLISHED") {
      throw new Error("Paket wisata trip belum dibuka untuk pemesanan publik");
    }

    // 2. Fetch Schedule along with Package Tiers
    const schedule = await tx.tripSchedule.findUnique({
      where: { id: input.scheduleId },
      include: {
        schedulePackages: {
          include: {
            packageTier: true,
          },
        },
      },
    });

    if (!schedule || schedule.tripId !== trip.id) {
      throw new Error("Jadwal keberangkatan tidak ditemukan untuk paket trip ini");
    }

    if (schedule.status !== "OPEN") {
      throw new Error("Jadwal keberangkatan ini telah ditutup atau dibatalkan");
    }

    // 3. Cutoff & Last-minute Logic
    const now = new Date();
    const cutoffDate = new Date(schedule.bookingCutoffAt);
    const isCutoffPassed = now.getTime() > cutoffDate.getTime();
    let isLastMinute = false;
    let approvalStatus: "NOT_REQUIRED" | "PENDING" = "NOT_REQUIRED";
    let approvalExpiresAt: Date | null = null;

    if (isCutoffPassed) {
      if (!schedule.allowLastMinute) {
        throw new Error(
          "Pemesanan ditutup karena telah melewati batas waktu cutoff reservasi jadwal ini"
        );
      }

      isLastMinute = true;
      if (schedule.requiresApprovalIfLastMinute) {
        approvalStatus = "PENDING";
        // Approval expires at departure date or 24 hours from now, whichever is earlier
        const departureTime = new Date(schedule.departureDate).getTime();
        const maxApprovalTime = now.getTime() + 24 * 60 * 60 * 1000;
        approvalExpiresAt = new Date(Math.min(departureTime, maxApprovalTime));
      }
    }

    // 4. Validate Items, Calculate Pricing & Required Seats
    let totalParticipants = 0;
    let totalSeats = 0;
    let subtotalAmount = 0;

    const validatedItems: Array<{
      schedulePackageId: string;
      tierId: string;
      tierNameSnapshot: string;
      pricingTypeSnapshot: "PER_PERSON" | "PER_GROUP";
      unitPriceSnapshot: number;
      quantity: number;
      seatCount: number;
      subtotal: number;
      participantDetails?: Prisma.InputJsonValue;
    }> = [];

    for (const item of input.items) {
      const schedulePkg = schedule.schedulePackages.find(
        (sp) => sp.id === item.schedulePackageId
      );

      if (!schedulePkg) {
        throw new Error(
          `Variasi paket dengan ID ${item.schedulePackageId} tidak valid untuk jadwal ini`
        );
      }

      if (!schedulePkg.isAvailable || !schedulePkg.packageTier.isActive) {
        throw new Error(
          `Variasi paket ${schedulePkg.packageTier.name} sedang tidak tersedia`
        );
      }

      const tier = schedulePkg.packageTier;
      const unitPrice =
        schedulePkg.priceOverride !== null
          ? Number(schedulePkg.priceOverride)
          : Number(tier.basePrice);

      let itemParticipants = 0;
      let itemSeats = 0;
      const itemSubtotal = unitPrice * item.quantity;

      if (tier.pricingType === "PER_PERSON") {
        if (item.quantity < tier.minParticipants) {
          throw new Error(
            `Jumlah peserta untuk paket ${tier.name} minimal ${tier.minParticipants} orang`
          );
        }
        if (tier.maxParticipants && item.quantity > tier.maxParticipants) {
          throw new Error(
            `Jumlah peserta untuk paket ${tier.name} maksimal ${tier.maxParticipants} orang`
          );
        }
        itemParticipants = item.quantity;
        itemSeats = item.quantity * tier.seatsPerUnit;
      } else {
        // PER_GROUP
        itemParticipants = tier.seatsPerUnit * item.quantity;
        itemSeats = tier.seatsPerUnit * item.quantity;
      }

      totalParticipants += itemParticipants;
      totalSeats += itemSeats;
      subtotalAmount += itemSubtotal;

      validatedItems.push({
        schedulePackageId: schedulePkg.id,
        tierId: tier.id,
        tierNameSnapshot: tier.name,
        pricingTypeSnapshot: tier.pricingType,
        unitPriceSnapshot: unitPrice,
        quantity: item.quantity,
        seatCount: itemSeats,
        subtotal: itemSubtotal,
        participantDetails: (item.participantDetails as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      });
    }

    // 5. Check Quota Availability & Hold Seats
    const currentOccupied = schedule.bookedCount + schedule.heldCount;
    if (currentOccupied + totalSeats > schedule.maxQuota) {
      const remaining = Math.max(0, schedule.maxQuota - currentOccupied);
      throw new Error(
        `Kuota kursi tidak mencukupi. Sisa kursi tersedia: ${remaining}, jumlah diminta: ${totalSeats}`
      );
    }

    // Increment held count atomically
    await tx.tripSchedule.update({
      where: { id: schedule.id },
      data: {
        heldCount: {
          increment: totalSeats,
        },
      },
    });

    // 6. Handle Deposit vs Full Payment
    const discountAmount = 0;
    const totalAmount = subtotalAmount - discountAmount;
    const isDeposit = Boolean(options?.isDeposit);
    let depositAmount = 0;
    let settlementDueDate: Date | null = null;

    if (isDeposit) {
      // DP requires departure to be more than 7 days away so settlement date is valid
      const depDate = new Date(schedule.departureDate);
      const minDepositCutoff = new Date(depDate.getTime() - 7 * 24 * 60 * 60 * 1000);
      if (now.getTime() >= minDepositCutoff.getTime()) {
        throw new Error(
          "Pembayaran uang muka (DP) hanya tersedia untuk keberangkatan lebih dari 7 hari ke depan. Silakan pilih pembayaran penuh."
        );
      }

      // 30% down payment
      depositAmount = Math.round(totalAmount * 0.3);
      // Settlement due 7 days before departure
      settlementDueDate = minDepositCutoff;
    }

    // 7. Snapshots & Expiration
    const defaultCancellationPolicy =
      "Pembatalan sebelum H-10 pengembalian dana 100%, pada atau setelah H-10 pengembalian dana 50% (khusus pembayaran penuh). Uang muka (DP) tidak dapat dikembalikan.";

    const orderNumber = generateTripOrderNumber();
    // 60 minutes payment window (or 24h if waiting admin review)
    const reservationExpiresAt = new Date(
      now.getTime() + (approvalStatus === "PENDING" ? 24 : 1) * 60 * 60 * 1000
    );

    // 8. Create TripBooking
    const booking = await tx.tripBooking.create({
      data: {
        orderNumber,
        buyerId,
        tripId: trip.id,
        scheduleId: schedule.id,

        // Snapshots
        tripTitleSnapshot: trip.title,
        departureDateSnapshot: schedule.departureDate,
        returnDateSnapshot: schedule.returnDate,
        meetingPointSnapshot: `${trip.meetingPointName} — ${trip.meetingPointAddress}`,
        cancellationPolicySnapshot:
          trip.cancellationPolicy || defaultCancellationPolicy,
        termsSnapshot: trip.termsAndConditions || "",

        totalParticipants,
        totalSeats,
        subtotalAmount: new Prisma.Decimal(subtotalAmount),
        discountAmount: new Prisma.Decimal(discountAmount),
        totalAmount: new Prisma.Decimal(totalAmount),
        paidAmount: new Prisma.Decimal(0),

        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        approvalStatus,

        isLastMinute,
        approvalExpiresAt,

        seatsHeld: totalSeats,
        reservationExpiresAt,

        isDeposit,
        depositAmount: new Prisma.Decimal(depositAmount),
        settlementDueDate,

        customerName: input.customerName,
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
        specialRequests: input.specialRequests || null,

        items: {
          create: validatedItems.map((item) => ({
            schedulePackageId: item.schedulePackageId,
            tierId: item.tierId,
            tierNameSnapshot: item.tierNameSnapshot,
            pricingTypeSnapshot: item.pricingTypeSnapshot,
            unitPriceSnapshot: new Prisma.Decimal(item.unitPriceSnapshot),
            quantity: item.quantity,
            seatCount: item.seatCount,
            subtotal: new Prisma.Decimal(item.subtotal),
            participantDetails: item.participantDetails,
          })),
        },
      },
      include: {
        items: true,
        trip: {
          select: {
            id: true,
            title: true,
            slug: true,
            coverImage: true,
          },
        },
        schedule: true,
      },
    });

    return booking;
  });
}

// =============================================================================
// 2. Confirm Payment & Move Held Seats to Booked Seats
// =============================================================================

export interface ConfirmPaymentOptions {
  midtransOrderId: string;
  midtransTransactionId?: string;
  grossAmount: number;
  paymentMethod?: string;
  paidAt?: Date;
  rawWebhook?: Prisma.InputJsonValue;
}

export async function confirmTripPayment(options: ConfirmPaymentOptions) {
  return await prisma.$transaction(async (tx) => {
    // 1. Find existing payment or find by midtransOrderId
    const payment = await tx.tripPayment.findUnique({
      where: { midtransOrderId: options.midtransOrderId },
      include: {
        booking: {
          include: {
            schedule: true,
          },
        },
      },
    });

    if (!payment) {
      throw new Error(
        `Catatan pembayaran dengan Order ID ${options.midtransOrderId} tidak ditemukan`
      );
    }

    if (payment.status === "SUCCESS") {
      return { payment, alreadyProcessed: true };
    }

    const booking = payment.booking;
    const schedule = booking.schedule;
    const now = options.paidAt ?? new Date();

    // 2. Update Payment record
    const updatedPayment = await tx.tripPayment.update({
      where: { id: payment.id },
      data: {
        status: "SUCCESS",
        midtransTransactionId: options.midtransTransactionId ?? payment.midtransTransactionId,
        paymentMethod: options.paymentMethod ?? payment.paymentMethod,
        paidAt: now,
        ...(options.rawWebhook !== undefined
          ? { rawWebhook: options.rawWebhook }
          : {}),
      },
    });

    // 3. Update Booking Payment Status
    const newPaidAmount = Number(booking.paidAmount) + options.grossAmount;
    const isFullyPaid = newPaidAmount >= Number(booking.totalAmount);
    const newPaymentStatus = isFullyPaid ? "FULLY_PAID" : "PARTIALLY_PAID";

    // Transfer held seats to booked seats (only on initial payment confirmation)
    const seatsToTransfer = booking.seatsHeld;

    if (seatsToTransfer > 0) {
      await tx.tripSchedule.update({
        where: { id: schedule.id },
        data: {
          heldCount: {
            decrement: seatsToTransfer,
          },
          bookedCount: {
            increment: seatsToTransfer,
          },
        },
      });
    }

    const updatedBooking = await tx.tripBooking.update({
      where: { id: booking.id },
      data: {
        status: "CONFIRMED",
        paymentStatus: newPaymentStatus,
        paidAmount: new Prisma.Decimal(newPaidAmount),
        seatsHeld: 0,
      },
    });

    // 4. Auto close schedule if max quota reached
    const refreshedSchedule = await tx.tripSchedule.findUnique({
      where: { id: schedule.id },
    });

    if (
      refreshedSchedule &&
      refreshedSchedule.bookedCount >= refreshedSchedule.maxQuota
    ) {
      await tx.tripSchedule.update({
        where: { id: schedule.id },
        data: { status: "CLOSED" },
      });
    }

    return {
      payment: updatedPayment,
      booking: updatedBooking,
      alreadyProcessed: false,
    };
  });
}

// =============================================================================
// 3. Booking Cancellation & Refund Policy Calculation
// =============================================================================

export interface CancelBookingOptions {
  bookingId: string;
  cancelledById: string;
  reason: string;
  isAdmin?: boolean;
}

export function calculateTripRefundAmount(
  booking: {
    isDeposit: boolean;
    paidAmount: Prisma.Decimal | number;
    departureDateSnapshot: Date;
  },
  currentDate = new Date()
): {
  isEligible: boolean;
  refundPercentage: number;
  refundAmount: number;
  daysRemaining: number;
  explanation: string;
} {
  const depTime = new Date(booking.departureDateSnapshot).getTime();
  const nowTime = currentDate.getTime();
  const diffDays = Math.floor((depTime - nowTime) / (1000 * 60 * 60 * 24));
  const paid = Number(booking.paidAmount);

  if (paid <= 0) {
    return {
      isEligible: false,
      refundPercentage: 0,
      refundAmount: 0,
      daysRemaining: diffDays,
      explanation: "Belum ada pembayaran yang tercatat pada pesanan ini.",
    };
  }

  // Aturan Proyek: DP tidak dapat dikembalikan
  if (booking.isDeposit) {
    return {
      isEligible: false,
      refundPercentage: 0,
      refundAmount: 0,
      daysRemaining: diffDays,
      explanation:
        "Sesuai kebijakan pemesanan, pembayaran uang muka (DP) bersifat non-refundable (tidak dapat dikembalikan).",
    };
  }

  // Pembayaran penuh
  if (diffDays >= 10) {
    // Sebelum H-10: 100%
    return {
      isEligible: true,
      refundPercentage: 100,
      refundAmount: paid,
      daysRemaining: diffDays,
      explanation: `Pembatalan dilakukan ${diffDays} hari sebelum keberangkatan (sebelum H-10). Memenuhi syarat pengembalian dana 100%.`,
    };
  } else if (diffDays >= 0) {
    // Pada atau setelah H-10: 50%
    const half = Math.round(paid * 0.5);
    return {
      isEligible: true,
      refundPercentage: 50,
      refundAmount: half,
      daysRemaining: diffDays,
      explanation: `Pembatalan dilakukan ${diffDays} hari sebelum keberangkatan (H-10 atau kurang). Memenuhi syarat pengembalian dana 50%.`,
    };
  } else {
    // Sudah lewat hari keberangkatan
    return {
      isEligible: false,
      refundPercentage: 0,
      refundAmount: 0,
      daysRemaining: diffDays,
      explanation:
        "Jadwal keberangkatan telah berlalu. Tidak ada pengembalian dana.",
    };
  }
}

export async function cancelTripBooking(options: CancelBookingOptions) {
  return await prisma.$transaction(async (tx) => {
    const booking = await tx.tripBooking.findUnique({
      where: { id: options.bookingId },
      include: {
        schedule: true,
      },
    });

    if (!booking) {
      throw new Error("Pemesanan trip tidak ditemukan");
    }

    if (booking.status === "CANCELLED") {
      throw new Error("Pemesanan ini sudah dibatalkan sebelumnya");
    }

    if (booking.status === "EXPIRED") {
      throw new Error("Pemesanan yang telah kedaluwarsa tidak dapat dibatalkan");
    }

    if (booking.status === "COMPLETED") {
      throw new Error("Pemesanan yang telah selesai tidak dapat dibatalkan");
    }

    const schedule = booking.schedule;
    const now = new Date();

    // Case 1: Booking is PENDING_PAYMENT
    if (booking.status === "PENDING_PAYMENT") {
      if (booking.seatsHeld > 0) {
        await tx.tripSchedule.update({
          where: { id: schedule.id },
          data: {
            heldCount: {
              decrement: booking.seatsHeld,
            },
          },
        });
      }

      const updated = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
          cancellationReason: options.reason,
          cancelledAt: now,
          cancelledBy: options.cancelledById,
          seatsHeld: 0,
        },
      });

      return {
        booking: updated,
        refund: null,
        message: "Pemesanan dibatalkan. Kuota yang ditahan telah dilepaskan.",
      };
    }

    // Case 2: Booking is CONFIRMED (buyer paid)
    // Release booked seats
    await tx.tripSchedule.update({
      where: { id: schedule.id },
      data: {
        bookedCount: {
          decrement: booking.totalSeats,
        },
        // Reopen schedule if it was previously closed
        ...(schedule.status === "CLOSED" ? { status: "OPEN" } : {}),
      },
    });

    // Calculate refund based on snapshot policy
    const refundCalc = calculateTripRefundAmount(booking, now);

    let createdRefund = null;
    if (refundCalc.refundAmount > 0) {
      createdRefund = await tx.tripRefund.create({
        data: {
          bookingId: booking.id,
          requestedAmount: new Prisma.Decimal(refundCalc.refundAmount),
          status: "REQUESTED",
          reason: options.reason,
          adminNotes: refundCalc.explanation,
          requestedById: options.cancelledById,
          requestedAt: now,
        },
      });
    }

    const updated = await tx.tripBooking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        cancellationReason: options.reason,
        cancelledAt: now,
        cancelledBy: options.cancelledById,
      },
    });

    return {
      booking: updated,
      refund: createdRefund,
      refundCalculation: refundCalc,
      message: `Pemesanan berhasil dibatalkan. ${refundCalc.explanation}`,
    };
  });
}

// =============================================================================
// 4. Admin Last-Minute Approval Workflow
// =============================================================================

export async function reviewLastMinuteBooking(
  adminId: string,
  input: TripBookingApprovalInput
) {
  return await prisma.$transaction(async (tx) => {
    const booking = await tx.tripBooking.findUnique({
      where: { id: input.bookingId },
      include: {
        schedule: true,
      },
    });

    if (!booking) {
      throw new Error("Pemesanan tidak ditemukan");
    }

    if (booking.approvalStatus !== "PENDING") {
      throw new Error(
        `Pemesanan ini tidak memerlukan persetujuan atau status persetujuan sudah: ${booking.approvalStatus}`
      );
    }

    const now = new Date();

    if (input.action === "APPROVED") {
      // Approve booking, allow buyer to proceed to payment
      const updated = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          approvalStatus: "APPROVED",
          approvedAt: now,
          approvedById: adminId,
          // Give buyer 1 hour from approval time to complete payment
          reservationExpiresAt: new Date(now.getTime() + 60 * 60 * 1000),
        },
      });

      return {
        booking: updated,
        message: "Pemesanan disetujui. Pembeli sekarang dapat melanjutkan pembayaran.",
      };
    } else {
      // REJECTED: release held quota immediately
      if (booking.seatsHeld > 0) {
        await tx.tripSchedule.update({
          where: { id: booking.scheduleId },
          data: {
            heldCount: {
              decrement: booking.seatsHeld,
            },
          },
        });
      }

      const updated = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          approvalStatus: "REJECTED",
          status: "CANCELLED",
          rejectionReason: input.rejectionReason || "Ditolak oleh admin",
          cancelledAt: now,
          cancelledBy: adminId,
          seatsHeld: 0,
        },
      });

      return {
        booking: updated,
        message: "Pemesanan ditolak dan kuota telah dilepaskan kembali.",
      };
    }
  });
}

// =============================================================================
// 5. Cleanup Expired Pending Reservations
// =============================================================================

export async function cleanupExpiredPendingReservations() {
  const now = new Date();

  // Find all expired pending bookings that still hold seats
  const expiredBookings = await prisma.tripBooking.findMany({
    where: {
      status: "PENDING_PAYMENT",
      reservationExpiresAt: {
        lt: now,
      },
      seatsHeld: {
        gt: 0,
      },
    },
    select: {
      id: true,
      scheduleId: true,
      seatsHeld: true,
      orderNumber: true,
    },
  });

  let releasedCount = 0;

  for (const b of expiredBookings) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.tripSchedule.update({
          where: { id: b.scheduleId },
          data: {
            heldCount: {
              decrement: b.seatsHeld,
            },
          },
        });

        await tx.tripBooking.update({
          where: { id: b.id },
          data: {
            status: "EXPIRED",
            seatsHeld: 0,
          },
        });
      });
      releasedCount++;
    } catch (err) {
      console.error(`Gagal merilis reservasi kedaluwarsa ${b.orderNumber}:`, err);
    }
  }

  return { expiredBookingsCount: expiredBookings.length, releasedCount };
}
