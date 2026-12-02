/**
 * TEST SUITE: TAHAP 2.4.2.1 — REFUND SERVICE HARDENING & DUPLICATE REFUND FIX
 *
 * Menguji secara komprehensif logika service layer refund pada PostgreSQL nyata:
 * 1. Pembatalan booking dengan full payment (> H-10 dan <= H-10).
 * 2. Pembatalan booking dengan DP saja (non-refundable DP).
 * 3. Pembatalan booking dengan DP dan pelunasan (refund hanya porsi pelunasan).
 * 4. Webhook pembayaran identik yang dikirim berulang (idempotent no-duplicate).
 * 5. Webhook pembayaran terlambat setelah booking dibatalkan (100% late payment refund).
 * 6. Pembayaran baru yang benar-benar masuk setelah booking CANCELLED.
 * 7. Overpayment / duplicate payment (kelebihan dana otomatis direfund).
 * 8. Dua webhook identik yang diproses secara bersamaan (concurrency lock).
 * 9. Dua refund request yang berpotensi memproses nominal pembayaran sama.
 * 10. Validasi nominal refund tidak melebihi batas pembayaran eligible.
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  createTripBooking,
  confirmTripPayment,
  cancelTripBooking,
  calculateTripRefundAmount,
  validateRefundAmounts,
  getWibCalendarDayDiff,
} from "../lib/trip-service";
import type { TripBookingCreateInput } from "../lib/trip-validators";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("FATAL: DATABASE_URL tidak disetel di .env.local!");
  process.exit(1);
}

const adapter = new PrismaPg({ connectionString, max: 25 });
const prisma = new PrismaClient({ adapter });

let totalAssertions = 0;
let passedAssertions = 0;

function assert(condition: boolean, desc: string) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`  ✓ [PASS] ${desc}`);
  } else {
    console.error(`  ✗ [FAIL] ${desc}`);
    throw new Error(`Assertion failed: ${desc}`);
  }
}

async function runRefundHardeningTests() {
  console.log("======================================================================");
  console.log("TAHAP 2.4.2.1 — REFUND SERVICE HARDENING & DUPLICATE REFUND FIX TEST");
  console.log("======================================================================\n");

  // Setup Fixture Pengujian Terisolasi
  console.log("--- Menyiapkan Fixture Uji Refund Terisolasi di PostgreSQL ---");
  const testBuyer = await prisma.user.create({
    data: {
      email: `refund-tester-${Date.now()}@triptest.local`,
      name: "Refund Service Tester",
      passwordHash: "hash-dummy",
      role: "BUYER",
    },
  });

  const testTrip = await prisma.trip.create({
    data: {
      slug: `test-refund-trip-${Date.now()}`,
      title: "Trip Uji Refund Banyuwangi",
      description: "Trip dummy untuk pengujian refund service hardening",
      category: "Open Trip",
      durationDays: 3,
      durationNights: 2,
      durationLabel: "3D2N",
      meetingPointName: "Stasiun Banyuwangi Kota",
      meetingPointAddress: "Banyuwangi, Jawa Timur",
      coverImage: "https://example.com/cover.jpg",
      status: "PUBLISHED",
      termsAndConditions: '<!-- DP_CONFIG:{"type":"FIXED","value":300000} --> Ketentuan Trip Banyuwangi',
    },
  });

  const tier = await prisma.tripPackageTier.create({
    data: {
      tripId: testTrip.id,
      name: "Paket Premium",
      pricingType: "PER_PERSON",
      basePrice: new Prisma.Decimal(1000000), // Rp1.000.000 per orang
      seatsPerUnit: 1,
      isActive: true,
    },
  });

  console.log(`  ✓ Fixture dibuat: User ${testBuyer.id}, Trip ${testTrip.id}, Tier ${tier.id}\n`);

  try {
    // =========================================================================
    // SKENARIO 1: Pembatalan Booking Full Payment
    // =========================================================================
    console.log("--- SKENARIO 1: Pembatalan Booking dengan Full Payment ---");
    {
      // 1A. Pembatalan Sebelum H-10 (> 10 hari) -> 100% Refund
      const depEarly = new Date(Date.now() + 15 * 24 * 3600 * 1000); // H+15
      const schedEarly = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: depEarly,
          bookingCutoffAt: new Date(depEarly.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkgEarly = await prisma.tripSchedulePackage.create({
        data: { scheduleId: schedEarly.id, packageTierId: tier.id, isAvailable: true },
      });

      const bEarly = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: schedEarly.id,
          items: [{ schedulePackageId: schedPkgEarly.id, quantity: 1 }],
          customerName: "Buyer 1A",
          customerEmail: "buyer1a@test.com",
          customerPhone: "08123456789",
          isDeposit: false,
        },
        { idempotencyKey: `key-rf-1a-${Date.now()}` }
      );

      // Bayar penuh
      const pay1A = await prisma.tripPayment.create({
        data: {
          bookingId: bEarly.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-1A-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });
      await confirmTripPayment({
        midtransOrderId: pay1A.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });

      // Batal sebelum H-10
      const cancel1A = await cancelTripBooking({
        bookingId: bEarly.id,
        cancelledById: testBuyer.id,
        reason: "Ada urusan keluarga mendadak sebelum H-10",
      });

      assert(cancel1A.booking.status === "CANCELLED", "Booking 1A berstatus CANCELLED");
      assert(cancel1A.refund !== null, "Refund 1A berhasil dibuat");
      assert(Number(cancel1A.refund?.requestedAmount) === 1000000, "Refund 1A adalah 100% (Rp1.000.000)");
      assert(cancel1A.refund?.status === "REQUESTED", "Status refund 1A adalah REQUESTED");

      // 1B. Pembatalan Pada/Setelah H-10 (<= 10 hari) -> 50% Refund
      const depLate = new Date(Date.now() + 5 * 24 * 3600 * 1000); // H+5
      const schedLate = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: depLate,
          bookingCutoffAt: new Date(depLate.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkgLate = await prisma.tripSchedulePackage.create({
        data: { scheduleId: schedLate.id, packageTierId: tier.id, isAvailable: true },
      });

      const bLate = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: schedLate.id,
          items: [{ schedulePackageId: schedPkgLate.id, quantity: 1 }],
          customerName: "Buyer 1B",
          customerEmail: "buyer1b@test.com",
          customerPhone: "08123456789",
          isDeposit: false,
        },
        { idempotencyKey: `key-rf-1b-${Date.now()}` }
      );

      const pay1B = await prisma.tripPayment.create({
        data: {
          bookingId: bLate.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-1B-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });
      await confirmTripPayment({
        midtransOrderId: pay1B.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });

      const cancel1B = await cancelTripBooking({
        bookingId: bLate.id,
        cancelledById: testBuyer.id,
        reason: "Pembatalan saat H-5",
      });

      assert(cancel1B.booking.status === "CANCELLED", "Booking 1B berstatus CANCELLED");
      assert(cancel1B.refund !== null, "Refund 1B berhasil dibuat");
      assert(Number(cancel1B.refund?.requestedAmount) === 500000, "Refund 1B adalah 50% (Rp500.000)");
      assert(cancel1B.refund?.status === "REQUESTED", "Status refund 1B adalah REQUESTED");
    }

    // =========================================================================
    // SKENARIO 2: Pembatalan Booking dengan DP Saja (Non-refundable)
    // =========================================================================
    console.log("\n--- SKENARIO 2: Pembatalan Booking dengan DP Saja ---");
    {
      const depDP = new Date(Date.now() + 20 * 24 * 3600 * 1000); // H+20
      const schedDP = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: depDP,
          bookingCutoffAt: new Date(depDP.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkgDP = await prisma.tripSchedulePackage.create({
        data: { scheduleId: schedDP.id, packageTierId: tier.id, isAvailable: true },
      });

      const bDP = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: schedDP.id,
          items: [{ schedulePackageId: schedPkgDP.id, quantity: 1 }],
          customerName: "Buyer 2 DP",
          customerEmail: "buyer2@test.com",
          customerPhone: "08123456789",
          isDeposit: true,
        },
        { isDeposit: true, idempotencyKey: `key-rf-2-${Date.now()}` }
      );

      // Bayar DP Rp300.000
      const payDP = await prisma.tripPayment.create({
        data: {
          bookingId: bDP.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-DP-${Date.now()}`,
          amount: new Prisma.Decimal(300000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "DOWN_PAYMENT",
        },
      });
      await confirmTripPayment({
        midtransOrderId: payDP.midtransOrderId,
        grossAmount: 300000,
        paidAt: new Date(),
      });

      // Batal pesanan DP saja
      const cancelDP = await cancelTripBooking({
        bookingId: bDP.id,
        cancelledById: testBuyer.id,
        reason: "Batal pesanan DP saja",
      });

      assert(cancelDP.booking.status === "CANCELLED", "Booking DP berstatus CANCELLED");
      assert(cancelDP.refund === null, "Tidak ada TripRefund dibuat untuk DP (0% refund, non-refundable)");
      assert(cancelDP.refundCalculation?.refundAmount === 0, "Nominal refund DP adalah Rp0");
      assert(cancelDP.refundCalculation?.isEligible === false, "DP tidak eligible untuk refund");
    }

    // =========================================================================
    // SKENARIO 3: Pembatalan Booking dengan DP dan Pelunasan
    // =========================================================================
    console.log("\n--- SKENARIO 3: Pembatalan Booking dengan DP dan Pelunasan ---");
    {
      const depFullDP = new Date(Date.now() + 14 * 24 * 3600 * 1000); // H+14 (> H-10)
      const schedFullDP = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: depFullDP,
          bookingCutoffAt: new Date(depFullDP.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkgFullDP = await prisma.tripSchedulePackage.create({
        data: { scheduleId: schedFullDP.id, packageTierId: tier.id, isAvailable: true },
      });

      const bFullDP = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: schedFullDP.id,
          items: [{ schedulePackageId: schedPkgFullDP.id, quantity: 1 }],
          customerName: "Buyer 3 DP+Pelunasan",
          customerEmail: "buyer3@test.com",
          customerPhone: "08123456789",
          isDeposit: true,
        },
        { isDeposit: true, idempotencyKey: `key-rf-3-${Date.now()}` }
      );

      // 1. Bayar DP Rp300.000
      const payPart1 = await prisma.tripPayment.create({
        data: {
          bookingId: bFullDP.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-PART1-${Date.now()}`,
          amount: new Prisma.Decimal(300000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "DOWN_PAYMENT",
        },
      });
      await confirmTripPayment({
        midtransOrderId: payPart1.midtransOrderId,
        grossAmount: 300000,
        paidAt: new Date(),
      });

      // 2. Bayar Pelunasan Rp700.000
      const payPart2 = await prisma.tripPayment.create({
        data: {
          bookingId: bFullDP.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-PART2-${Date.now()}`,
          amount: new Prisma.Decimal(700000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });
      await confirmTripPayment({
        midtransOrderId: payPart2.midtransOrderId,
        grossAmount: 700000,
        paidAt: new Date(),
      });

      // Batal sebelum H-10: DP Rp300.000 hangus, pelunasan Rp700.000 berhak 100%
      const cancelFullDP = await cancelTripBooking({
        bookingId: bFullDP.id,
        cancelledById: testBuyer.id,
        reason: "Batal booking DP+Pelunasan sebelum H-10",
      });

      assert(cancelFullDP.booking.status === "CANCELLED", "Booking DP+Pelunasan berstatus CANCELLED");
      assert(cancelFullDP.refund !== null, "Refund berhasil dibuat");
      assert(
        Number(cancelFullDP.refund?.requestedAmount) === 700000,
        "Refund dihitung HANYA dari porsi pelunasan Rp700.000 (DP Rp300.000 terlindungi/non-refundable)"
      );
      assert(
        cancelFullDP.refund?.paymentId === payPart2.id,
        "Refund tertaut ke paymentId pelunasan yang berhak di-refund"
      );
    }

    // =========================================================================
    // SKENARIO 4: Webhook Pembayaran Identik yang Dikirim Berulang (Idempotency)
    // =========================================================================
    console.log("\n--- SKENARIO 4: Webhook Pembayaran Identik yang Dikirim Berulang ---");
    {
      const dep4 = new Date(Date.now() + 10 * 24 * 3600 * 1000);
      const sched4 = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: dep4,
          bookingCutoffAt: new Date(dep4.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkg4 = await prisma.tripSchedulePackage.create({
        data: { scheduleId: sched4.id, packageTierId: tier.id, isAvailable: true },
      });

      const b4 = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: sched4.id,
          items: [{ schedulePackageId: schedPkg4.id, quantity: 1 }],
          customerName: "Buyer 4 Idempotency",
          customerEmail: "buyer4@test.com",
          customerPhone: "08123456789",
          isDeposit: false,
        },
        { idempotencyKey: `key-rf-4-${Date.now()}` }
      );

      const pay4 = await prisma.tripPayment.create({
        data: {
          bookingId: b4.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-IDEM-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });

      // Webhook 1: First time processing
      const res1 = await confirmTripPayment({
        midtransOrderId: pay4.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });
      assert(res1.alreadyProcessed === false, "Webhook 1 diproses baru (alreadyProcessed: false)");

      // Webhook 2: Identical replay
      const res2 = await confirmTripPayment({
        midtransOrderId: pay4.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });
      assert(res2.alreadyProcessed === true, "Webhook 2 identik diabaikan (alreadyProcessed: true)");

      // Webhook 3: Third retry
      const res3 = await confirmTripPayment({
        midtransOrderId: pay4.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });
      assert(res3.alreadyProcessed === true, "Webhook 3 retry diabaikan (alreadyProcessed: true)");

      // Pastikan paidAmount tetap 1000000 (tidak terduplikasi)
      const b4Check = await prisma.tripBooking.findUnique({ where: { id: b4.id } });
      assert(Number(b4Check!.paidAmount) === 1000000, "paidAmount booking tetap Rp1.000.000 tanpa inflasi");
    }

    // =========================================================================
    // SKENARIO 5: Webhook Pembayaran Terlambat Setelah Booking Dibatalkan
    // =========================================================================
    console.log("\n--- SKENARIO 5: Webhook Pembayaran Terlambat Setelah Booking Dibatalkan ---");
    {
      const dep5 = new Date(Date.now() + 10 * 24 * 3600 * 1000);
      const sched5 = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: dep5,
          bookingCutoffAt: new Date(dep5.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkg5 = await prisma.tripSchedulePackage.create({
        data: { scheduleId: sched5.id, packageTierId: tier.id, isAvailable: true },
      });

      const b5 = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: sched5.id,
          items: [{ schedulePackageId: schedPkg5.id, quantity: 1 }],
          customerName: "Buyer 5 Late Webhook",
          customerEmail: "buyer5@test.com",
          customerPhone: "08123456789",
          isDeposit: false,
        },
        { idempotencyKey: `key-rf-5-${Date.now()}` }
      );

      const pay5 = await prisma.tripPayment.create({
        data: {
          bookingId: b5.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-LATE-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });

      // Booking dibatalkan saat pembayaran masih PENDING
      await cancelTripBooking({
        bookingId: b5.id,
        cancelledById: testBuyer.id,
        reason: "Batal sebelum bayar",
      });

      // Webhook terlambat masuk setelah booking CANCELLED
      const lateRes = await confirmTripPayment({
        midtransOrderId: pay5.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });

      assert(lateRes.alreadyProcessed === false, "Webhook terlambat pertama kali diproses");
      assert(lateRes.refund !== null && lateRes.refund !== undefined, "Tiket TripRefund otomatis dibuat untuk late payment");
      assert(
        Number(lateRes.refund?.requestedAmount) === 1000000,
        "Nominal refund late payment adalah 100% dari dana yang masuk (Rp1.000.000)"
      );
      assert(lateRes.refund?.paymentId === pay5.id, "Refund tertaut ke paymentId pembayaran terlambat");

      // Webhook terlambat kedua dikirim ulang
      const lateRetry = await confirmTripPayment({
        midtransOrderId: pay5.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });
      assert(lateRetry.alreadyProcessed === true, "Retry webhook terlambat diabaikan (alreadyProcessed: true)");

      // Verifikasi di DB hanya ada tepat 1 refund untuk payment5
      const refundsPay5 = await prisma.tripRefund.findMany({ where: { paymentId: pay5.id } });
      assert(refundsPay5.length === 1, "Tepat 1 row TripRefund di database untuk pembayaran terlambat");
    }

    // =========================================================================
    // SKENARIO 6: Pembayaran Baru yang Masuk Setelah Booking CANCELLED
    // =========================================================================
    console.log("\n--- SKENARIO 6: Pembayaran Baru yang Benar-Benar Masuk Setelah Booking CANCELLED ---");
    {
      const dep6 = new Date(Date.now() + 12 * 24 * 3600 * 1000);
      const sched6 = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: dep6,
          bookingCutoffAt: new Date(dep6.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkg6 = await prisma.tripSchedulePackage.create({
        data: { scheduleId: sched6.id, packageTierId: tier.id, isAvailable: true },
      });

      const b6 = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: sched6.id,
          items: [{ schedulePackageId: schedPkg6.id, quantity: 1 }],
          customerName: "Buyer 6 Extra Payment",
          customerEmail: "buyer6@test.com",
          customerPhone: "08123456789",
          isDeposit: false,
        },
        { idempotencyKey: `key-rf-6-${Date.now()}` }
      );

      // Bayar pertama dan batalkan
      const pay6A = await prisma.tripPayment.create({
        data: {
          bookingId: b6.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-6A-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });
      await confirmTripPayment({
        midtransOrderId: pay6A.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });
      const cancel6A = await cancelTripBooking({
        bookingId: b6.id,
        cancelledById: testBuyer.id,
        reason: "Batal pesanan 6",
      });
      assert(cancel6A.refund !== null, "Refund pembatalan pertama dibuat (Rp1.000.000)");

      // Sekarang ada pembayaran KEDUA yang benar-benar baru masuk untuk booking ini
      const pay6B = await prisma.tripPayment.create({
        data: {
          bookingId: b6.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-6B-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });
      const res6B = await confirmTripPayment({
        midtransOrderId: pay6B.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });

      assert(res6B.refund !== null, "Pembayaran baru pada booking CANCELLED menghasilkan refund baru");
      assert(Number(res6B.refund?.requestedAmount) === 1000000, "Nominal refund pembayaran kedua adalah Rp1.000.000");
      assert(res6B.refund?.paymentId === pay6B.id, "Refund kedua tertaut ke paymentId pembayaran baru");

      // Cek total refund aktif di database: tepat 2 refund (1.000.000 + 1.000.000 = 2.000.000)
      const allRefunds6 = await prisma.tripRefund.findMany({ where: { bookingId: b6.id } });
      assert(allRefunds6.length === 2, "Terdapat tepat 2 record refund untuk 2 pembayaran nyata");
      const totalRef6 = allRefunds6.reduce((s, r) => s + Number(r.requestedAmount), 0);
      assert(totalRef6 === 2000000, "Total refund Rp2.000.000 sama persis dengan total dana yang diterima");
    }

    // =========================================================================
    // SKENARIO 7: Overpayment / Duplicate Payment Handling
    // =========================================================================
    console.log("\n--- SKENARIO 7: Overpayment / Duplicate Payment ---");
    {
      const dep7 = new Date(Date.now() + 10 * 24 * 3600 * 1000);
      const sched7 = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: dep7,
          bookingCutoffAt: new Date(dep7.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkg7 = await prisma.tripSchedulePackage.create({
        data: { scheduleId: sched7.id, packageTierId: tier.id, isAvailable: true },
      });

      const b7 = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: sched7.id,
          items: [{ schedulePackageId: schedPkg7.id, quantity: 1 }],
          customerName: "Buyer 7 Overpayment",
          customerEmail: "buyer7@test.com",
          customerPhone: "08123456789",
          isDeposit: false,
        },
        { idempotencyKey: `key-rf-7-${Date.now()}` }
      );

      // Bayar lunas Rp1.000.000
      const pay7A = await prisma.tripPayment.create({
        data: {
          bookingId: b7.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-7A-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });
      await confirmTripPayment({
        midtransOrderId: pay7A.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });

      // Bayar kedua (overpayment Rp1.000.000)
      const pay7B = await prisma.tripPayment.create({
        data: {
          bookingId: b7.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-7B-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });
      const res7B = await confirmTripPayment({
        midtransOrderId: pay7B.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });

      assert(res7B.refund !== null && res7B.refund !== undefined, "Refund overpayment otomatis dibuat");
      assert(Number(res7B.refund?.requestedAmount) === 1000000, "Nominal refund overpayment tepat Rp1.000.000");
      assert(res7B.refund?.paymentId === pay7B.id, "Refund overpayment tertaut ke paymentId transaksi kedua");

      // Cek booking status & paidAmount
      const b7Check = await prisma.tripBooking.findUnique({ where: { id: b7.id } });
      assert(Number(b7Check!.paidAmount) === 1000000, "paidAmount booking tetap dibatasi pada total tagihan (Rp1.000.000)");
      assert(b7Check!.paymentStatus === "FULLY_PAID", "Status pembayaran tetap FULLY_PAID");
    }

    // =========================================================================
    // SKENARIO 8: Dua Webhook Identik yang Diproses Secara Bersamaan (Concurrency)
    // =========================================================================
    console.log("\n--- SKENARIO 8: Dua Webhook Identik Diproses Bersamaan (Concurrency) ---");
    {
      const dep8 = new Date(Date.now() + 10 * 24 * 3600 * 1000);
      const sched8 = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: dep8,
          bookingCutoffAt: new Date(dep8.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkg8 = await prisma.tripSchedulePackage.create({
        data: { scheduleId: sched8.id, packageTierId: tier.id, isAvailable: true },
      });

      const b8 = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: sched8.id,
          items: [{ schedulePackageId: schedPkg8.id, quantity: 1 }],
          customerName: "Buyer 8 Concurrency",
          customerEmail: "buyer8@test.com",
          customerPhone: "08123456789",
          isDeposit: false,
        },
        { idempotencyKey: `key-rf-8-${Date.now()}` }
      );

      const pay8 = await prisma.tripPayment.create({
        data: {
          bookingId: b8.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-CONCUR-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });

      // Jalankan 2 pemanggilan webhook bersamaan dengan Promise.all
      const [callA, callB] = await Promise.all([
        confirmTripPayment({
          midtransOrderId: pay8.midtransOrderId,
          grossAmount: 1000000,
          paidAt: new Date(),
        }),
        confirmTripPayment({
          midtransOrderId: pay8.midtransOrderId,
          grossAmount: 1000000,
          paidAt: new Date(),
        }),
      ]);

      const results = [callA.alreadyProcessed, callB.alreadyProcessed];
      assert(
        results.includes(false) && results.includes(true),
        "Tepat salah satu webhook memproses (alreadyProcessed: false) dan webhook paralel lain idempoten (alreadyProcessed: true)"
      );

      const b8Check = await prisma.tripBooking.findUnique({ where: { id: b8.id } });
      assert(Number(b8Check!.paidAmount) === 1000000, "paidAmount booking tetap tepat Rp1.000.000");
    }

    // =========================================================================
    // SKENARIO 9: Dua Refund Request yang Berpotensi Memproses Nominal yang Sama
    // =========================================================================
    console.log("\n--- SKENARIO 9: Dua Refund Request yang Berpotensi Memproses Nominal Sama ---");
    {
      const dep9 = new Date(Date.now() + 15 * 24 * 3600 * 1000);
      const sched9 = await prisma.tripSchedule.create({
        data: {
          tripId: testTrip.id,
          departureDate: dep9,
          bookingCutoffAt: new Date(dep9.getTime() - 48 * 3600 * 1000),
          maxQuota: 10,
          bookedCount: 0,
          heldCount: 0,
          status: "OPEN",
        },
      });
      const schedPkg9 = await prisma.tripSchedulePackage.create({
        data: { scheduleId: sched9.id, packageTierId: tier.id, isAvailable: true },
      });

      const b9 = await createTripBooking(
        testBuyer.id,
        {
          tripId: testTrip.id,
          scheduleId: sched9.id,
          items: [{ schedulePackageId: schedPkg9.id, quantity: 1 }],
          customerName: "Buyer 9 Double Cancel",
          customerEmail: "buyer9@test.com",
          customerPhone: "08123456789",
          isDeposit: false,
        },
        { idempotencyKey: `key-rf-9-${Date.now()}` }
      );

      const pay9 = await prisma.tripPayment.create({
        data: {
          bookingId: b9.id,
          buyerId: testBuyer.id,
          midtransOrderId: `ORDER-9-${Date.now()}`,
          amount: new Prisma.Decimal(1000000),
          status: "PENDING",
          paymentMethod: "qris",
          purpose: "FULL_PAYMENT",
        },
      });
      await confirmTripPayment({
        midtransOrderId: pay9.midtransOrderId,
        grossAmount: 1000000,
        paidAt: new Date(),
      });

      // Pembatalan pertama
      const cancel1 = await cancelTripBooking({
        bookingId: b9.id,
        cancelledById: testBuyer.id,
        reason: "Pembatalan pertama",
      });
      assert(cancel1.refund !== null, "Refund pembatalan pertama berhasil dibuat");

      // Pembatalan kedua (harus ditolak karena booking sudah CANCELLED)
      let cancel2Failed = false;
      try {
        await cancelTripBooking({
          bookingId: b9.id,
          cancelledById: testBuyer.id,
          reason: "Pembatalan kedua yang tidak sah",
        });
      } catch (err: any) {
        cancel2Failed = true;
        assert(
          err.message.includes("sudah dibatalkan sebelumnya"),
          "Pembatalan kedua ditolak dengan pesan: 'Pemesanan ini sudah dibatalkan sebelumnya'"
        );
      }
      assert(cancel2Failed, "Pembatalan kedua berhasil digagalkan");

      // Cek jumlah tiket refund di DB: tetap 1
      const refunds9 = await prisma.tripRefund.findMany({ where: { bookingId: b9.id } });
      assert(refunds9.length === 1, "Tidak terjadi duplikasi tiket refund pada pembatalan ganda");
    }

    // =========================================================================
    // SKENARIO 10: Validasi Nominal Refund Tidak Melebihi Batas Pembayaran
    // =========================================================================
    console.log("\n--- SKENARIO 10: Validasi Nominal Refund & Decimal Safety ---");
    {
      // 1. requestedAmount tidak boleh negatif
      const vNeg = validateRefundAmounts({ requestedAmount: -50000 });
      assert(!vNeg.isValid, "requestedAmount negatif berhasil ditolak");

      // 2. approvedAmount melebihi requestedAmount
      const vAppExceed = validateRefundAmounts({
        requestedAmount: 500000,
        approvedAmount: 600000,
      });
      assert(!vAppExceed.isValid, "approvedAmount melebihi requestedAmount berhasil ditolak");

      // 3. processedAmount melebihi approvedAmount
      const vProcExceed = validateRefundAmounts({
        requestedAmount: 500000,
        approvedAmount: 400000,
        processedAmount: 450000,
      });
      assert(!vProcExceed.isValid, "processedAmount melebihi approvedAmount berhasil ditolak");

      // 4. Valid flow
      const vValid = validateRefundAmounts({
        requestedAmount: 500000,
        approvedAmount: 400000,
        processedAmount: 400000,
      });
      assert(vValid.isValid, "Alur approval dan disbursement bertingkat yang valid disetujui");

      // 5. Kalkulator refund precision
      const calcDPZero = calculateTripRefundAmount({
        isDeposit: true,
        depositAmount: 300000,
        paidAmount: 300000,
        departureDateSnapshot: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      });
      assert(calcDPZero.refundAmount === 0 && !calcDPZero.isEligible, "DP saja selalu menghasilkan Rp0");

      const calcPostDep = calculateTripRefundAmount({
        isDeposit: false,
        paidAmount: 1000000,
        departureDateSnapshot: new Date(Date.now() - 2 * 24 * 3600 * 1000), // H-2 lalu
      });
      assert(calcPostDep.refundAmount === 0 && !calcPostDep.isEligible, "Pembatalan setelah keberangkatan menghasilkan Rp0");
    }

    console.log("\n======================================================================");
    console.log(`🎉 SELURUH PENGUJIAN REFUND SERVICE HARDENING BERHASIL! (${passedAssertions} / ${totalAssertions} Assertions)`);
    console.log("======================================================================\n");
  } finally {
    console.log("--- Membersihkan Data Uji Refund Terisolasi ---");
    try {
      const testBookings = await prisma.tripBooking.findMany({
        where: { tripId: testTrip.id },
        select: { id: true },
      });
      const bIds = testBookings.map((b) => b.id);
      if (bIds.length > 0) {
        await prisma.tripRefund.deleteMany({ where: { bookingId: { in: bIds } } });
        await prisma.tripPayment.deleteMany({ where: { bookingId: { in: bIds } } });
        await prisma.tripBookingItem.deleteMany({ where: { bookingId: { in: bIds } } });
        await prisma.tripBooking.deleteMany({ where: { id: { in: bIds } } });
      }
      await prisma.tripSchedulePackage.deleteMany({ where: { schedule: { tripId: testTrip.id } } });
      await prisma.tripSchedule.deleteMany({ where: { tripId: testTrip.id } });
      await prisma.tripPackageTier.deleteMany({ where: { tripId: testTrip.id } });
      await prisma.trip.delete({ where: { id: testTrip.id } });
      await prisma.user.delete({ where: { id: testBuyer.id } });
      console.log("  ✓ Data fixture uji refund dibersihkan secara bersih dan aman.\n");
    } catch (cleanErr) {
      console.warn("  ⚠ Warning saat membersihkan fixture:", cleanErr);
    }
    await prisma.$disconnect();
  }
}

runRefundHardeningTests().catch((err) => {
  console.error("Test Suite Execution Failed:", err);
  process.exit(1);
});
