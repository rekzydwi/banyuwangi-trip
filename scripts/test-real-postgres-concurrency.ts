/**
 * TEST SUITE: TAHAP 2.3.2 — REAL POSTGRESQL CONCURRENCY & BOOKING INTEGRITY TEST
 *
 * Menjalankan pengujian konkurensi langsung pada PostgreSQL Supabase nyata:
 * - Menggunakan pg_advisory_xact_lock dan SELECT ... FOR UPDATE nyata di level database
 * - Menjalankan request paralel sejati (Promise.all) melalui pool koneksi terpisah
 * - Menguji 8 skenario wajib:
 *   A. Perebutan satu kuota tersisa (2 request -> 1 menang, 1 gagal)
 *   B. Perebutan lima kuota tersisa (10 request -> 5 menang, 5 gagal)
 *   C. Concurrency checkout dengan variasi kapasitas kursi (mencegah overcapacity)
 *   D. Idempotency under concurrency (request serentak -> 1 booking, tanpa hold ganda)
 *   E. Booking expiration konkruen dengan checkout baru (kuota tidak lepas ganda/negatif)
 *   F. Pembatalan booking bersamaan (kuota dilepas tepat 1 kali)
 *   G. Rekonsiliasi pembayaran bersamaan (heldCount -> bookedCount tepat 1 kali)
 *   H. Transaction rollback integrity (kegagalan atomik, kuota tidak bocor)
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  createTripBooking,
  confirmTripPayment,
  cancelTripBooking,
  cleanupExpiredPendingReservations,
} from "../lib/trip-service";
import type { TripBookingCreateInput } from "../lib/trip-validators";

// Gunakan connection string dari .env.local
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("FATAL: DATABASE_URL tidak disetel di .env.local!");
  process.exit(1);
}

// Inisialisasi adapter dengan pool kapasitas tinggi untuk pengujian konkurensi paralel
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

async function runConcurrencyTests() {
  console.log("======================================================================");
  console.log("TAHAP 2.3.2 — REAL POSTGRESQL CONCURRENCY & BOOKING INTEGRITY TEST");
  console.log("======================================================================\n");

  // 1. Dapatkan Versi PostgreSQL Ground Truth
  const versionRes = await prisma.$queryRaw<Array<{ version: string }>>`SELECT version();`;
  const pgVersion = versionRes[0]?.version || "Unknown";
  console.log(`Ground Truth Database: ${pgVersion}`);
  console.log(`Database Connection: ${connectionString!.replace(/:[^:@]+@/, ":****@")}\n`);

  // 2. Setup Fixture Pengujian (Isolated Test Scope)
  console.log("--- Menyiapkan Fixture Uji Terisolasi di PostgreSQL ---");
  const testBuyerEmail = `concurrency-tester-${Date.now()}@triptest.local`;
  const buyer = await prisma.user.create({
    data: {
      email: testBuyerEmail,
      name: "Concurrency Tester",
      passwordHash: "hash-not-used-in-test",
      role: "BUYER",
    },
  });
  console.log(`  ✓ Test Buyer dibuat: ${buyer.id} (${buyer.email})`);

  const testTripSlug = `test-concurrency-trip-${Date.now()}`;
  const trip = await prisma.trip.create({
    data: {
      slug: testTripSlug,
      title: "Trip Uji Konkurensi Banyuwangi",
      description: "Trip dummy untuk pengujian transaksi dan lock PostgreSQL",
      category: "Open Trip",
      durationDays: 2,
      durationNights: 1,
      durationLabel: "2D1N",
      meetingPointName: "Stasiun Banyuwangi Kota",
      meetingPointAddress: "Banyuwangi, Jawa Timur",
      coverImage: "https://example.com/cover.jpg",
      status: "PUBLISHED",
    },
  });

  const tier = await prisma.tripPackageTier.create({
    data: {
      tripId: trip.id,
      name: "Standard Package",
      pricingType: "PER_PERSON",
      basePrice: new Prisma.Decimal(100000),
      seatsPerUnit: 1,
      isActive: true,
    },
  });
  console.log(`  ✓ Test Trip & Tier dibuat: Trip ${trip.id}, Tier ${tier.id}\n`);

  try {
    // =========================================================================
    // SKENARIO A: Perebutan Satu Kuota (Remaining: 1, Concurrent Requests: 2)
    // =========================================================================
    console.log("--- SKENARIO A: Perebutan 1 Kuota Tersisa (2 Request Konkuren) ---");
    const departureA = new Date(Date.now() + 14 * 24 * 3600 * 1000); // H+14
    const scheduleA = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate: departureA,
        bookingCutoffAt: new Date(departureA.getTime() - 48 * 3600 * 1000),
        maxQuota: 10,
        bookedCount: 9,
        heldCount: 0,
        status: "OPEN",
      },
    });
    const schedPkgA = await prisma.tripSchedulePackage.create({
      data: { scheduleId: scheduleA.id, packageTierId: tier.id, isAvailable: true },
    });

    const bookingInputA: TripBookingCreateInput = {
      tripId: trip.id,
      scheduleId: scheduleA.id,
      items: [{ schedulePackageId: schedPkgA.id, quantity: 1 }],
      customerName: "Buyer Skenario A",
      customerEmail: "buyer-a@test.com",
      customerPhone: "08123456789",
      isDeposit: false,
    };

    // Jalankan 2 request secara benar-benar paralel
    const resultsA = await Promise.allSettled([
      createTripBooking(buyer.id, bookingInputA),
      createTripBooking(buyer.id, bookingInputA),
    ]);

    const fulfilledA = resultsA.filter((r) => r.status === "fulfilled");
    const rejectedA = resultsA.filter((r) => r.status === "rejected");

    assert(fulfilledA.length === 1, "Tepat 1 request berhasil mendapatkan kuota");
    assert(rejectedA.length === 1, "Tepat 1 request ditolak karena kuota habis");
    if (rejectedA[0].status === "rejected") {
      assert(
        rejectedA[0].reason?.message?.includes("Kuota kursi tidak mencukupi"),
        "Pesan error penolakan menyebutkan kuota kursi tidak mencukupi"
      );
    }

    const checkA = await prisma.tripSchedule.findUnique({ where: { id: scheduleA.id } });
    assert(checkA!.heldCount === 1, "heldCount di PostgreSQL bertambah tepat 1");
    assert(checkA!.bookedCount === 9, "bookedCount tetap 9");
    assert(
      checkA!.bookedCount + checkA!.heldCount <= checkA!.maxQuota,
      "Integritas kuota terjaga: bookedCount + heldCount <= maxQuota (10 <= 10)"
    );

    // =========================================================================
    // SKENARIO B: Perebutan Lima Kuota (Remaining: 5, Concurrent Requests: 10)
    // =========================================================================
    console.log("\n--- SKENARIO B: Perebutan 5 Kuota Tersisa (10 Request Konkuren) ---");
    const departureB = new Date(Date.now() + 15 * 24 * 3600 * 1000);
    const scheduleB = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate: departureB,
        bookingCutoffAt: new Date(departureB.getTime() - 48 * 3600 * 1000),
        maxQuota: 10,
        bookedCount: 5,
        heldCount: 0,
        status: "OPEN",
      },
    });
    const schedPkgB = await prisma.tripSchedulePackage.create({
      data: { scheduleId: scheduleB.id, packageTierId: tier.id, isAvailable: true },
    });

    const bookingInputB: TripBookingCreateInput = {
      tripId: trip.id,
      scheduleId: scheduleB.id,
      items: [{ schedulePackageId: schedPkgB.id, quantity: 1 }],
      customerName: "Buyer Skenario B",
      customerEmail: "buyer-b@test.com",
      customerPhone: "08123456789",
      isDeposit: false,
    };

    // Jalankan 10 request bersamaan serentak
    const resultsB = await Promise.allSettled(
      Array.from({ length: 10 }).map((_, i) =>
        createTripBooking(buyer.id, {
          ...bookingInputB,
          customerName: `Buyer B-${i + 1}`,
        })
      )
    );

    const fulfilledB = resultsB.filter((r) => r.status === "fulfilled");
    const rejectedB = resultsB.filter((r) => r.status === "rejected");

    assert(fulfilledB.length === 5, "Tepat 5 request berhasil mendapatkan kuota");
    assert(rejectedB.length === 5, "Tepat 5 request ditolak karena kapasitas penuh");

    const checkB = await prisma.tripSchedule.findUnique({ where: { id: scheduleB.id } });
    assert(checkB!.heldCount === 5, "heldCount bertambah tepat 5");
    assert(checkB!.bookedCount === 5, "bookedCount tetap 5");
    assert(
      checkB!.bookedCount + checkB!.heldCount === checkB!.maxQuota,
      "Integritas kuota terjaga: total terisi tepat sama dengan maxQuota (10 = 10)"
    );

    // =========================================================================
    // SKENARIO C: Concurrency Checkout Multi-Seat (Mencegah Overcapacity)
    // =========================================================================
    console.log("\n--- SKENARIO C: Concurrency Checkout Multi-Seat (Mencegah Over-Allocation) ---");
    const departureC = new Date(Date.now() + 16 * 24 * 3600 * 1000);
    const scheduleC = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate: departureC,
        bookingCutoffAt: new Date(departureC.getTime() - 48 * 3600 * 1000),
        maxQuota: 6,
        bookedCount: 2,
        heldCount: 0, // sisa 4 kursi
        status: "OPEN",
      },
    });
    const schedPkgC = await prisma.tripSchedulePackage.create({
      data: { scheduleId: scheduleC.id, packageTierId: tier.id, isAvailable: true },
    });

    // 3 request serentak: Req1(2 kursi), Req2(3 kursi), Req3(2 kursi). Total diminta = 7 > 4.
    const resultsC = await Promise.allSettled([
      createTripBooking(buyer.id, {
        ...bookingInputB,
        scheduleId: scheduleC.id,
        items: [{ schedulePackageId: schedPkgC.id, quantity: 2 }],
      }),
      createTripBooking(buyer.id, {
        ...bookingInputB,
        scheduleId: scheduleC.id,
        items: [{ schedulePackageId: schedPkgC.id, quantity: 3 }],
      }),
      createTripBooking(buyer.id, {
        ...bookingInputB,
        scheduleId: scheduleC.id,
        items: [{ schedulePackageId: schedPkgC.id, quantity: 2 }],
      }),
    ]);

    const checkC = await prisma.tripSchedule.findUnique({ where: { id: scheduleC.id } });
    assert(
      checkC!.bookedCount + checkC!.heldCount <= checkC!.maxQuota,
      `Tidak terjadi over-allocation: occupied (${checkC!.bookedCount + checkC!.heldCount}) <= maxQuota (${checkC!.maxQuota})`
    );

    // =========================================================================
    // SKENARIO D: Idempotency Under Concurrency
    // =========================================================================
    console.log("\n--- SKENARIO D: Idempotency under High Concurrency (Same Key) ---");
    const departureD = new Date(Date.now() + 17 * 24 * 3600 * 1000);
    const scheduleD = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate: departureD,
        bookingCutoffAt: new Date(departureD.getTime() - 48 * 3600 * 1000),
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 0,
        status: "OPEN",
      },
    });
    const schedPkgD = await prisma.tripSchedulePackage.create({
      data: { scheduleId: scheduleD.id, packageTierId: tier.id, isAvailable: true },
    });

    const sharedKey = `idem-conc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const inputD: TripBookingCreateInput = {
      tripId: trip.id,
      scheduleId: scheduleD.id,
      items: [{ schedulePackageId: schedPkgD.id, quantity: 2 }],
      customerName: "Idempotent Buyer",
      customerEmail: "idem@test.com",
      customerPhone: "08123456789",
      isDeposit: false,
    };

    // Jalankan 5 request serentak dengan key yang sama
    const resultsD = await Promise.all(
      Array.from({ length: 5 }).map(() =>
        createTripBooking(buyer.id, inputD, { idempotencyKey: sharedKey })
      )
    );

    // Semua harus mengembalikan booking orderNumber yang sama
    const firstOrderNumber = resultsD[0].orderNumber;
    const allSameOrder = resultsD.every((b) => b.orderNumber === firstOrderNumber);
    assert(allSameOrder, "Semua 5 request konkuren mengembalikan Order Number yang sama");

    // Hitung record aktual di DB
    const dbBookingsD = await prisma.tripBooking.findMany({
      where: { scheduleId: scheduleD.id },
    });
    assert(dbBookingsD.length === 1, "Tepat 1 record booking yang tercatat di database");

    const checkD = await prisma.tripSchedule.findUnique({ where: { id: scheduleD.id } });
    assert(checkD!.heldCount === 2, "heldCount hanya bertambah 1 kali (2 kursi, bukan 10 kursi)");

    // =========================================================================
    // SKENARIO E: Booking Expiration Concurrent with New Checkout
    // =========================================================================
    console.log("\n--- SKENARIO E: Booking Expiration Concurrent with New Checkout ---");
    const departureE = new Date(Date.now() + 18 * 24 * 3600 * 1000);
    const scheduleE = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate: departureE,
        bookingCutoffAt: new Date(departureE.getTime() - 48 * 3600 * 1000),
        maxQuota: 2,
        bookedCount: 0,
        heldCount: 2, // 2 kursi sedang dipegang booking kedaluwarsa
        status: "OPEN",
      },
    });
    const schedPkgE = await prisma.tripSchedulePackage.create({
      data: { scheduleId: scheduleE.id, packageTierId: tier.id, isAvailable: true },
    });

    // Buat booking yang kedaluwarsa 10 menit lalu
    const expiredBooking = await prisma.tripBooking.create({
      data: {
        orderNumber: `TRIP-EXP-${Date.now()}`,
        buyerId: buyer.id,
        tripId: trip.id,
        scheduleId: scheduleE.id,
        tripTitleSnapshot: trip.title,
        departureDateSnapshot: departureE,
        meetingPointSnapshot: "Stasiun",
        totalParticipants: 2,
        totalSeats: 2,
        subtotalAmount: new Prisma.Decimal(200000),
        totalAmount: new Prisma.Decimal(200000),
        seatsHeld: 2,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        customerName: "Buyer Expired E",
        customerEmail: "buyer-exp-e@test.com",
        customerPhone: "08123456789",
        reservationExpiresAt: new Date(Date.now() - 10 * 60 * 1000),
      },
    });

    // Jalankan cleanup dan booking baru bersamaan
    const inputE: TripBookingCreateInput = {
      tripId: trip.id,
      scheduleId: scheduleE.id,
      items: [{ schedulePackageId: schedPkgE.id, quantity: 2 }],
      customerName: "Buyer Baru E",
      customerEmail: "buyer-e@test.com",
      customerPhone: "08123456789",
      isDeposit: false,
    };

    await Promise.allSettled([
      cleanupExpiredPendingReservations(),
      createTripBooking(buyer.id, inputE),
    ]);

    const checkE = await prisma.tripSchedule.findUnique({ where: { id: scheduleE.id } });
    const refreshedExpired = await prisma.tripBooking.findUnique({ where: { id: expiredBooking.id } });

    assert(refreshedExpired!.status === "EXPIRED", "Booking lama berhasil ditandai EXPIRED");
    assert(refreshedExpired!.seatsHeld === 0, "seatsHeld booking kedaluwarsa dinolkan");
    assert(checkE!.heldCount >= 0, "heldCount tidak pernah bernilai negatif");
    assert(
      checkE!.bookedCount + checkE!.heldCount <= checkE!.maxQuota,
      `Integritas kuota terjaga setelah expiration konkruen: ${checkE!.heldCount} <= ${checkE!.maxQuota}`
    );

    // =========================================================================
    // SKENARIO F: Pembatalan Booking Bersamaan (Concurrent Cancellation)
    // =========================================================================
    console.log("\n--- SKENARIO F: Pembatalan Booking Bersamaan (Anti Double Release) ---");
    const departureF = new Date(Date.now() + 19 * 24 * 3600 * 1000);
    const scheduleF = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate: departureF,
        bookingCutoffAt: new Date(departureF.getTime() - 48 * 3600 * 1000),
        maxQuota: 5,
        bookedCount: 0,
        heldCount: 2,
        status: "OPEN",
      },
    });
    await prisma.tripSchedulePackage.create({
      data: { scheduleId: scheduleF.id, packageTierId: tier.id, isAvailable: true },
    });

    const bookingF = await prisma.tripBooking.create({
      data: {
        orderNumber: `TRIP-CANCEL-${Date.now()}`,
        buyerId: buyer.id,
        tripId: trip.id,
        scheduleId: scheduleF.id,
        tripTitleSnapshot: trip.title,
        departureDateSnapshot: departureF,
        meetingPointSnapshot: "Stasiun",
        totalParticipants: 2,
        totalSeats: 2,
        subtotalAmount: new Prisma.Decimal(200000),
        totalAmount: new Prisma.Decimal(200000),
        seatsHeld: 2,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        customerName: "Buyer Cancel F",
        customerEmail: "buyer-cancel-f@test.com",
        customerPhone: "08123456789",
      },
    });

    // Jalankan 3 pembatalan serentak untuk booking yang sama
    const cancelResults = await Promise.allSettled([
      cancelTripBooking({ bookingId: bookingF.id, cancelledById: buyer.id, reason: "Uji konkurensi" }),
      cancelTripBooking({ bookingId: bookingF.id, cancelledById: buyer.id, reason: "Uji konkurensi" }),
      cancelTripBooking({ bookingId: bookingF.id, cancelledById: buyer.id, reason: "Uji konkurensi" }),
    ]);

    const cancelSuccess = cancelResults.filter((r) => r.status === "fulfilled");
    const cancelRejected = cancelResults.filter((r) => r.status === "rejected");

    assert(cancelSuccess.length === 1, "Tepat 1 proses pembatalan yang berhasil");
    assert(cancelRejected.length === 2, "2 request pembatalan lainnya ditolak (sudah dibatalkan)");

    const checkF = await prisma.tripSchedule.findUnique({ where: { id: scheduleF.id } });
    assert(checkF!.heldCount === 0, "heldCount dikurangi tepat 1 kali (menjadi 0, bukan -2 atau -4)");

    // =========================================================================
    // SKENARIO G: Rekonsiliasi Pembayaran Bersamaan (Concurrent Confirmation)
    // =========================================================================
    console.log("\n--- SKENARIO G: Rekonsiliasi Pembayaran Bersamaan (Atomic Settlement) ---");
    const departureG = new Date(Date.now() + 20 * 24 * 3600 * 1000);
    const scheduleG = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate: departureG,
        bookingCutoffAt: new Date(departureG.getTime() - 48 * 3600 * 1000),
        maxQuota: 5,
        bookedCount: 0,
        heldCount: 2,
        status: "OPEN",
      },
    });

    const bookingG = await prisma.tripBooking.create({
      data: {
        orderNumber: `TRIP-PAY-${Date.now()}`,
        buyerId: buyer.id,
        tripId: trip.id,
        scheduleId: scheduleG.id,
        tripTitleSnapshot: trip.title,
        departureDateSnapshot: departureG,
        meetingPointSnapshot: "Stasiun",
        totalParticipants: 2,
        totalSeats: 2,
        subtotalAmount: new Prisma.Decimal(200000),
        totalAmount: new Prisma.Decimal(200000),
        seatsHeld: 2,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        customerName: "Buyer Cancel F",
        customerEmail: "buyer-cancel-f@test.com",
        customerPhone: "08123456789",
      },
    });

    const midtransOrderIdG = `${bookingG.orderNumber}-PAY-1`;
    await prisma.tripPayment.create({
      data: {
        booking: { connect: { id: bookingG.id } },
        buyer: { connect: { id: buyer.id } },
        midtransOrderId: midtransOrderIdG,
        amount: new Prisma.Decimal(200000),
        purpose: "FULL_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
    });

    // Jalankan 3 konfirmasi pembayaran secara serentak
    const confirmResults = await Promise.all([
      confirmTripPayment({
        midtransOrderId: midtransOrderIdG,
        grossAmount: 200000,
        paymentMethod: "qris",
      }),
      confirmTripPayment({
        midtransOrderId: midtransOrderIdG,
        grossAmount: 200000,
        paymentMethod: "qris",
      }),
      confirmTripPayment({
        midtransOrderId: midtransOrderIdG,
        grossAmount: 200000,
        paymentMethod: "qris",
      }),
    ]);

    const freshlyProcessed = confirmResults.filter((r) => !r.alreadyProcessed);
    const idempotentReplays = confirmResults.filter((r) => r.alreadyProcessed);

    assert(freshlyProcessed.length === 1, "Tepat 1 eksekusi yang memproses transfer kuota");
    assert(idempotentReplays.length === 2, "2 request lainnya mendeteksi alreadyProcessed: true");

    const checkG = await prisma.tripSchedule.findUnique({ where: { id: scheduleG.id } });
    assert(checkG!.heldCount === 0, "heldCount berpindah sempurna menjadi 0");
    assert(checkG!.bookedCount === 2, "bookedCount bertambah tepat 2 (tidak pernah 4 atau 6)");

    const checkBookingG = await prisma.tripBooking.findUnique({ where: { id: bookingG.id } });
    assert(checkBookingG!.status === "CONFIRMED", "Status booking menjadi CONFIRMED");
    assert(checkBookingG!.paymentStatus === "FULLY_PAID", "Status payment menjadi FULLY_PAID");

    // =========================================================================
    // SKENARIO H: Transaction Rollback Integrity
    // =========================================================================
    console.log("\n--- SKENARIO H: Transaction Rollback Integrity ---");
    const departureH = new Date(Date.now() + 21 * 24 * 3600 * 1000);
    const scheduleH = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate: departureH,
        bookingCutoffAt: new Date(departureH.getTime() - 48 * 3600 * 1000),
        maxQuota: 5,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      },
    });

    let rollbackErrorCaught = false;
    try {
      await prisma.$transaction(async (tx) => {
        // Kunci baris jadwal
        await tx.$queryRaw`SELECT id FROM "TripSchedule" WHERE id = ${scheduleH.id} FOR UPDATE;`;

        // Modifikasi heldCount
        await tx.tripSchedule.update({
          where: { id: scheduleH.id },
          data: { heldCount: { increment: 2 } },
        });

        // Lempar error sengaja di tengah transaksi
        throw new Error("SIMULATED_TRANSACTION_FAILURE");
      });
    } catch (err: any) {
      if (err.message === "SIMULATED_TRANSACTION_FAILURE") {
        rollbackErrorCaught = true;
      }
    }

    assert(rollbackErrorCaught, "Error simulasi transaksi berhasil ditangkap");

    const checkH = await prisma.tripSchedule.findUnique({ where: { id: scheduleH.id } });
    assert(checkH!.heldCount === 1, "heldCount kembali ke nilai semula (1) setelah rollback");
    assert(checkH!.bookedCount === 0, "bookedCount tetap 0");

    console.log("\n======================================================================");
    console.log(`🎉 SELURUH PENGUJIAN KONKURENSI POSTGRESQL SUKSES! (${passedAssertions} / ${totalAssertions} Assertions)`);
    console.log("======================================================================\n");
  } finally {
    // Teardown Fixture
    console.log("--- Membersihkan Data Uji Terisolasi di PostgreSQL ---");
    try {
      // Hapus data booking uji
      const testBookings = await prisma.tripBooking.findMany({
        where: { tripId: trip.id },
        select: { id: true },
      });
      const bIds = testBookings.map((b) => b.id);
      if (bIds.length > 0) {
        await prisma.tripPayment.deleteMany({ where: { bookingId: { in: bIds } } });
        await prisma.tripBookingItem.deleteMany({ where: { bookingId: { in: bIds } } });
        await prisma.tripBooking.deleteMany({ where: { id: { in: bIds } } });
      }
      await prisma.tripSchedulePackage.deleteMany({ where: { schedule: { tripId: trip.id } } });
      await prisma.tripSchedule.deleteMany({ where: { tripId: trip.id } });
      await prisma.tripPackageTier.deleteMany({ where: { tripId: trip.id } });
      await prisma.trip.delete({ where: { id: trip.id } });
      await prisma.user.delete({ where: { id: buyer.id } });
      console.log("  ✓ Seluruh fixture uji dibersihkan secara bersih dan aman.\n");
    } catch (cleanErr) {
      console.warn("  ⚠ Warning saat membersihkan fixture:", cleanErr);
    }
    await prisma.$disconnect();
  }
}

runConcurrencyTests().catch((err) => {
  console.error("Test Suite Execution Failed:", err);
  process.exit(1);
});
