/**
 * TEST SUITE: TAHAP 2.4.2.2.2 — REFUND DATABASE & SERVICE LAYER LIFECYCLE TEST
 *
 * Menguji secara komprehensif siklus hidup operasional refund pada PostgreSQL nyata:
 * 1. Approve refund penuh (default ke requestedAmount).
 * 2. Approve refund parsial (nominal disetujui < requestedAmount).
 * 3. Approve nominal melebihi requestedAmount (harus ditolak).
 * 4. Double approval (pencegahan persetujuan ganda).
 * 5. Reject refund (alasan penolakan & status REJECTED).
 * 6. Reject refund yang sudah APPROVED (harus ditolak).
 * 7. Process refund yang sudah APPROVED (dengan bukti transfer & rekening valid).
 * 8. Process tanpa bukti transfer (harus ditolak).
 * 9. Process nominal melebihi approvedAmount (harus ditolak).
 * 10. Double process (pencegahan pemrosesan ganda).
 * 11. Buyer mengubah rekening miliknya sendiri (berhasil tersimpan).
 * 12. Buyer mengubah rekening booking milik orang lain (IDOR protection - 403 / ditolak).
 * 13. Buyer mencoba mengubah rekening setelah refund PROCESSED (harus ditolak).
 * 14. Dua admin melakukan approval bersamaan (Concurrency lock test).
 * 15. Dua admin melakukan process bersamaan (Concurrency lock test).
 * 16. Verifikasi integritas nominal, audit trail admin, dan getAdminTripRefunds query.
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  createTripBooking,
  confirmTripPayment,
  cancelTripBooking,
  approveTripRefund,
  rejectTripRefund,
  processTripRefund,
  updateTripRefundBankAccount,
  getAdminTripRefunds,
  validateRefundAmounts,
} from "../lib/trip-service";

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

async function runRefundLifecycleTests() {
  console.log("======================================================================");
  console.log("TAHAP 2.4.2.2.2 — REFUND DATABASE & SERVICE LAYER LIFECYCLE TEST");
  console.log("======================================================================\n");

  const timestamp = Date.now();

  // Setup Fixture Pengujian Terisolasi
  console.log("--- Menyiapkan Fixture Uji Refund Lifecycle di PostgreSQL ---");
  const testBuyer1 = await prisma.user.create({
    data: {
      email: `buyer1-${timestamp}@lifecycle.local`,
      name: "Buyer Utama",
      passwordHash: "hash-dummy",
      role: "BUYER",
    },
  });

  const testBuyer2 = await prisma.user.create({
    data: {
      email: `buyer2-${timestamp}@lifecycle.local`,
      name: "Buyer Lain (Attacker)",
      passwordHash: "hash-dummy",
      role: "BUYER",
    },
  });

  const testAdmin1 = await prisma.user.create({
    data: {
      email: `admin1-${timestamp}@lifecycle.local`,
      name: "Admin Supervisor 1",
      passwordHash: "hash-dummy",
      role: "ADMIN",
    },
  });

  const testAdmin2 = await prisma.user.create({
    data: {
      email: `admin2-${timestamp}@lifecycle.local`,
      name: "Finance Officer 2",
      passwordHash: "hash-dummy",
      role: "ADMIN",
    },
  });

  const testTrip = await prisma.trip.create({
    data: {
      slug: `trip-lifecycle-${timestamp}`,
      title: "Trip Banyuwangi Lifecycle Test",
      description: "Trip dummy untuk lifecycle testing refund",
      category: "Open Trip",
      durationDays: 3,
      durationNights: 2,
      durationLabel: "3D2N",
      meetingPointName: "Stasiun Banyuwangi Kota",
      meetingPointAddress: "Banyuwangi, Jawa Timur",
      coverImage: "https://example.com/cover.jpg",
      status: "PUBLISHED",
    },
  });

  const tier = await prisma.tripPackageTier.create({
    data: {
      tripId: testTrip.id,
      name: "Paket Standar",
      pricingType: "PER_PERSON",
      basePrice: new Prisma.Decimal(500000), // Rp500.000
      seatsPerUnit: 1,
      isActive: true,
    },
  });

  // Schedule jauh di masa depan (> 15 hari) agar refund full 100%
  const departureDate = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
  const cutoffDate = new Date(departureDate.getTime() - 2 * 24 * 60 * 60 * 1000);

  const schedule = await prisma.tripSchedule.create({
    data: {
      tripId: testTrip.id,
      departureDate,
      maxQuota: 20,
      bookedCount: 0,
      heldCount: 0,
      bookingCutoffAt: cutoffDate,
      status: "OPEN",
    },
  });

  const schedulePackage = await prisma.tripSchedulePackage.create({
    data: {
      scheduleId: schedule.id,
      packageTierId: tier.id,
      isAvailable: true,
    },
  });

  console.log(`  ✓ Fixture Users, Trip, Tier, Schedule dibuat.\n`);

  async function createAndConfirmPayment(bookingId: string, buyerId: string, amount: number) {
    const pay = await prisma.tripPayment.create({
      data: {
        bookingId,
        buyerId,
        midtransOrderId: `ORDER-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        amount: new Prisma.Decimal(amount),
        status: "PENDING",
        paymentMethod: "qris",
        purpose: "FULL_PAYMENT",
      },
    });
    await confirmTripPayment({
      midtransOrderId: pay.midtransOrderId,
      grossAmount: amount,
      paidAt: new Date(),
    });
    return pay;
  }

  try {
    // -------------------------------------------------------------------------
    // SKENARIO 1: Approve Refund Penuh
    // -------------------------------------------------------------------------
    console.log("--- SKENARIO 1: Approve Refund Penuh (Default requestedAmount) ---");
    const booking1 = await createTripBooking(
      testBuyer1.id,
      {
        tripId: testTrip.id,
        scheduleId: schedule.id,
        items: [{ schedulePackageId: schedulePackage.id, quantity: 1 }],
        customerName: "Buyer Satu",
        customerEmail: "buyer1@lifecycle.local",
        customerPhone: "081234567890",
        isDeposit: false,
      },
      { idempotencyKey: `life-sc1-${timestamp}` }
    );

    await createAndConfirmPayment(booking1.id, testBuyer1.id, 500000);

    const cancel1 = await cancelTripBooking({
      bookingId: booking1.id,
      cancelledById: testBuyer1.id,
      reason: "Batal mendadak keperluan keluarga",
      bankAccount: {
        bankName: "BCA",
        accountNumber: "1234567890",
        accountHolderName: "Buyer Satu",
      },
    });

    assert(cancel1.refund !== null, "Tiket refund berhasil dibuat saat pembatalan");
    const refund1Id = cancel1.refund!.id;

    // Admin 1 menyetujui refund tanpa approvedAmount (harus default ke requestedAmount)
    const approve1 = await approveTripRefund(testAdmin1.id, {
      refundId: refund1Id,
      adminNotes: "Disetujui penuh sesuai kebijakan H-15",
    });

    assert(approve1.success === true, "approveTripRefund mengembalikan success true");
    assert(approve1.refund.status === "APPROVED", "Status refund berubah menjadi APPROVED");
    assert(
      Number(approve1.refund.approvedAmount) === 500000,
      "approvedAmount sama dengan requestedAmount (Rp500.000)"
    );
    assert(approve1.refund.approvedById === testAdmin1.id, "approvedById tercatat sebagai Admin 1");
    assert(approve1.refund.approvedAt !== null, "approvedAt tercatat dengan timestamp valid");
    assert(
      approve1.refund.adminNotes === "Disetujui penuh sesuai kebijakan H-15",
      "adminNotes tersimpan dengan benar"
    );

    // -------------------------------------------------------------------------
    // SKENARIO 2: Approve Refund Parsial
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 2: Approve Refund Parsial (approvedAmount < requestedAmount) ---");
    const booking2 = await createTripBooking(
      testBuyer1.id,
      {
        tripId: testTrip.id,
        scheduleId: schedule.id,
        items: [{ schedulePackageId: schedulePackage.id, quantity: 2 }], // 2 orang = Rp1.000.000
        customerName: "Buyer Dua",
        customerEmail: "buyer2@lifecycle.local",
        customerPhone: "081234567891",
        isDeposit: false,
      },
      { idempotencyKey: `life-sc2-${timestamp}` }
    );

    await createAndConfirmPayment(booking2.id, testBuyer1.id, 1000000);

    const cancel2 = await cancelTripBooking({
      bookingId: booking2.id,
      cancelledById: testBuyer1.id,
      reason: "Batal sebagian rombongan",
      bankAccount: {
        bankName: "Mandiri",
        accountNumber: "9876543210",
        accountHolderName: "Buyer Dua",
      },
    });

    const refund2Id = cancel2.refund!.id;
    assert(Number(cancel2.refund!.requestedAmount) === 1000000, "Requested refund Rp1.000.000");

    // Admin 1 menyetujui parsial Rp 750.000 (misal ada potongan administrasi non-kebijakan yang disepakati)
    const approve2 = await approveTripRefund(testAdmin1.id, {
      refundId: refund2Id,
      approvedAmount: 750000,
      adminNotes: "Disetujui parsial Rp750.000 setelah konfirmasi buyer",
    });

    assert(approve2.refund.status === "APPROVED", "Status refund berubah menjadi APPROVED");
    assert(
      Number(approve2.refund.approvedAmount) === 750000,
      "approvedAmount tercatat Rp750.000"
    );
    assert(
      Number(approve2.refund.requestedAmount) === 1000000,
      "requestedAmount tetap tidak berubah (Rp1.000.000)"
    );

    // -------------------------------------------------------------------------
    // SKENARIO 3: Approve Nominal Melebihi requestedAmount
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 3: Approve Nominal Melebihi requestedAmount (Harus Ditolak) ---");
    const booking3 = await createTripBooking(
      testBuyer1.id,
      {
        tripId: testTrip.id,
        scheduleId: schedule.id,
        items: [{ schedulePackageId: schedulePackage.id, quantity: 1 }],
        customerName: "Buyer Tiga",
        customerEmail: "buyer3@lifecycle.local",
        customerPhone: "081234567892",
        isDeposit: false,
      },
      { idempotencyKey: `life-sc3-${timestamp}` }
    );

    await createAndConfirmPayment(booking3.id, testBuyer1.id, 500000);

    const cancel3 = await cancelTripBooking({
      bookingId: booking3.id,
      cancelledById: testBuyer1.id,
      reason: "Batal trip",
    });

    const refund3Id = cancel3.refund!.id;

    let sc3Error = null;
    try {
      await approveTripRefund(testAdmin1.id, {
        refundId: refund3Id,
        approvedAmount: 600000, // Melebihi requestedAmount Rp500.000
      });
    } catch (err: any) {
      sc3Error = err.message;
    }

    assert(sc3Error !== null, "Approve nominal melebihi requestedAmount melempar error");
    assert(
      sc3Error!.includes("tidak boleh melebihi requestedAmount"),
      `Pesan error sesuai: ${sc3Error}`
    );

    const ref3Db = await prisma.tripRefund.findUnique({ where: { id: refund3Id } });
    assert(ref3Db?.status === "REQUESTED", "Status tiket di DB tetap REQUESTED");
    assert(ref3Db?.approvedAmount === null, "approvedAmount di DB tetap null");

    // -------------------------------------------------------------------------
    // SKENARIO 4: Double Approval (Pencegahan Persetujuan Ganda)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 4: Double Approval (Pencegahan Persetujuan Ganda) ---");
    // refund1 sudah APPROVED di Skenario 1. Coba approve lagi oleh Admin 2:
    let sc4Error = null;
    try {
      await approveTripRefund(testAdmin2.id, {
        refundId: refund1Id,
        approvedAmount: 500000,
      });
    } catch (err: any) {
      sc4Error = err.message;
    }

    assert(sc4Error !== null, "Double approval melempar error");
    assert(
      sc4Error!.includes("Hanya pengajuan berstatus REQUESTED yang dapat disetujui"),
      `Pesan error double approval sesuai: ${sc4Error}`
    );
    const ref1Check = await prisma.tripRefund.findUnique({ where: { id: refund1Id } });
    assert(ref1Check?.approvedById === testAdmin1.id, "approvedById tetap Admin 1 (tidak tertimpa)");

    // -------------------------------------------------------------------------
    // SKENARIO 5: Reject Refund
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 5: Reject Refund (Alasan Penolakan Wajib & Audit Trail) ---");
    // Gunakan refund3 yang masih berstatus REQUESTED
    const reject3 = await rejectTripRefund(testAdmin1.id, {
      refundId: refund3Id,
      rejectionReason: "Permohonan refund tidak memenuhi syarat dokumen yang diminta",
      adminNotes: "Catatan audit internal: dokumen identitas buram",
    });

    assert(reject3.success === true, "rejectTripRefund mengembalikan success true");
    assert(reject3.refund.status === "REJECTED", "Status refund menjadi REJECTED");
    assert(
      reject3.refund.rejectionReason === "Permohonan refund tidak memenuhi syarat dokumen yang diminta",
      "rejectionReason tersimpan di database"
    );
    assert(reject3.refund.rejectedById === testAdmin1.id, "rejectedById tersimpan sebagai Admin 1");
    assert(reject3.refund.rejectedAt !== null, "rejectedAt tersimpan dengan timestamp");

    // Verifikasi booking tetap CANCELLED dan kursi tidak berubah
    const booking3Check = await prisma.tripBooking.findUnique({ where: { id: booking3.id } });
    assert(booking3Check?.status === "CANCELLED", "Status booking tetap CANCELLED");

    // -------------------------------------------------------------------------
    // SKENARIO 6: Reject Refund yang Sudah APPROVED (Harus Ditolak)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 6: Reject Refund yang Sudah APPROVED (Harus Ditolak) ---");
    // refund2 sudah APPROVED. Coba reject:
    let sc6Error = null;
    try {
      await rejectTripRefund(testAdmin2.id, {
        refundId: refund2Id,
        rejectionReason: "Coba reject tiket yang sudah disetujui",
      });
    } catch (err: any) {
      sc6Error = err.message;
    }

    assert(sc6Error !== null, "Reject pada refund APPROVED melempar error");
    assert(
      sc6Error!.includes("Hanya pengajuan berstatus REQUESTED yang dapat ditolak"),
      `Pesan error sesuai: ${sc6Error}`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 7: Process Refund yang Sudah APPROVED
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 7: Process Refund yang Sudah APPROVED (Disbursement Sukses) ---");
    // refund1 sudah APPROVED dan memiliki rekening lengkap (BCA 1234567890 a.n Buyer Satu)
    const proofUrl1 = "https://res.cloudinary.com/trip-banyuwangi/image/upload/v123456/refund-proofs/proof-sc1.png";
    const process1 = await processTripRefund(testAdmin2.id, {
      refundId: refund1Id,
      transferProofUrl: proofUrl1,
      adminNotes: "Dana telah ditransfer via BCA KlikBisnis",
    });

    assert(process1.success === true, "processTripRefund mengembalikan success true");
    assert(process1.refund.status === "PROCESSED", "Status refund berubah menjadi PROCESSED");
    assert(
      Number(process1.refund.processedAmount) === 500000,
      "processedAmount otomatis default ke approvedAmount (Rp500.000)"
    );
    assert(process1.refund.transferProofUrl === proofUrl1, "transferProofUrl tersimpan dengan benar");
    assert(process1.refund.processedById === testAdmin2.id, "processedById tercatat sebagai Admin 2");
    assert(process1.refund.processedAt !== null, "processedAt tercatat dengan timestamp valid");

    // -------------------------------------------------------------------------
    // SKENARIO 8: Process Tanpa Bukti Transfer (Harus Ditolak)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 8: Process Tanpa Bukti Transfer (Harus Ditolak) ---");
    // refund2 berstatus APPROVED
    let sc8Error = null;
    try {
      await processTripRefund(testAdmin2.id, {
        refundId: refund2Id,
        transferProofUrl: "", // Bukti transfer kosong
      });
    } catch (err: any) {
      sc8Error = err.message;
    }

    assert(sc8Error !== null, "Process tanpa bukti transfer melempar error");
    assert(
      sc8Error!.includes("transferProofUrl") || sc8Error!.includes("Bukti transfer"),
      `Pesan error sesuai: ${sc8Error}`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 9: Process Nominal Melebihi approvedAmount (Harus Ditolak)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 9: Process Nominal Melebihi approvedAmount (Harus Ditolak) ---");
    // refund2 approvedAmount adalah 750.000. Coba process dengan nominal 800.000:
    let sc9Error = null;
    try {
      await processTripRefund(testAdmin2.id, {
        refundId: refund2Id,
        processedAmount: 800000, // Melebihi approvedAmount Rp750.000
        transferProofUrl: "https://example.com/proof.jpg",
      });
    } catch (err: any) {
      sc9Error = err.message;
    }

    assert(sc9Error !== null, "Process nominal > approvedAmount melempar error");
    assert(
      sc9Error!.includes("tidak boleh melebihi approvedAmount"),
      `Pesan error sesuai: ${sc9Error}`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 10: Double Process (Pencegahan Pemrosesan Ganda)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 10: Double Process (Pencegahan Pemrosesan Ganda) ---");
    // refund1 sudah PROCESSED di Skenario 7. Coba process lagi:
    let sc10Error = null;
    try {
      await processTripRefund(testAdmin1.id, {
        refundId: refund1Id,
        transferProofUrl: "https://example.com/another-proof.jpg",
      });
    } catch (err: any) {
      sc10Error = err.message;
    }

    assert(sc10Error !== null, "Double process melempar error");
    assert(
      sc10Error!.includes("Hanya refund berstatus APPROVED yang dapat diproses"),
      `Pesan error sesuai: ${sc10Error}`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 11: Buyer Mengubah Rekening Miliknya
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 11: Buyer Mengubah Rekening Miliknya Sendiri ---");
    const booking4 = await createTripBooking(
      testBuyer1.id,
      {
        tripId: testTrip.id,
        scheduleId: schedule.id,
        items: [{ schedulePackageId: schedulePackage.id, quantity: 1 }],
        customerName: "Buyer Empat",
        customerEmail: "buyer4@lifecycle.local",
        customerPhone: "081234567894",
        isDeposit: false,
      },
      { idempotencyKey: `life-sc4-${timestamp}` }
    );

    await createAndConfirmPayment(booking4.id, testBuyer1.id, 500000);

    const cancel4 = await cancelTripBooking({
      bookingId: booking4.id,
      cancelledById: testBuyer1.id,
      reason: "Batal trip tanpa rekening awal",
      // Tanpa bankAccount awal
    });

    const refund4Id = cancel4.refund!.id;
    const ref4Before = await prisma.tripRefund.findUnique({ where: { id: refund4Id } });
    assert(ref4Before?.bankName === null, "Rekening awal masih null");

    // Buyer 1 melengkapi rekening miliknya
    const updateRek4 = await updateTripRefundBankAccount(testBuyer1.id, {
      refundId: refund4Id,
      bankName: "BNI",
      accountNumber: "0123456789",
      accountHolderName: "Buyer Empat Rekening Baru",
    });

    assert(updateRek4.success === true, "updateTripRefundBankAccount mengembalikan success true");
    assert(updateRek4.refund.bankName === "BNI", "bankName berhasil diupdate");
    assert(updateRek4.refund.accountNumber === "0123456789", "accountNumber berhasil diupdate");
    assert(
      updateRek4.refund.accountHolderName === "Buyer Empat Rekening Baru",
      "accountHolderName berhasil diupdate"
    );

    // -------------------------------------------------------------------------
    // SKENARIO 12: Buyer Mengubah Rekening Booking Orang Lain (IDOR Protection)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 12: Buyer Mengubah Rekening Orang Lain (IDOR Protection) ---");
    // Buyer 2 mencoba mengubah rekening refund milik Buyer 1 (refund4)
    let sc12Error = null;
    try {
      await updateTripRefundBankAccount(testBuyer2.id, {
        refundId: refund4Id,
        bankName: "HACKED_BANK",
        accountNumber: "9999999999",
        accountHolderName: "Attacker Buyer 2",
      });
    } catch (err: any) {
      sc12Error = err.message;
    }

    assert(sc12Error !== null, "IDOR attempt melempar error");
    assert(
      sc12Error!.includes("tidak berhak") || sc12Error!.includes("tidak memiliki hak akses"),
      `Pesan error IDOR protection sesuai: ${sc12Error}`
    );

    const ref4Check = await prisma.tripRefund.findUnique({ where: { id: refund4Id } });
    assert(ref4Check?.bankName === "BNI", "Rekening korban tetap BNI (tidak dibobol)");
    assert(ref4Check?.accountNumber === "0123456789", "Nomor rekening korban tidak berubah");

    // -------------------------------------------------------------------------
    // SKENARIO 13: Buyer Mencoba Mengubah Rekening Setelah PROCESSED
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 13: Mengubah Rekening Setelah PROCESSED (Harus Ditolak) ---");
    // refund1 sudah PROCESSED di Skenario 7
    let sc13Error = null;
    try {
      await updateTripRefundBankAccount(testBuyer1.id, {
        refundId: refund1Id,
        bankName: "BCA",
        accountNumber: "9999999999",
        accountHolderName: "Ganti Setelah Transfer",
      });
    } catch (err: any) {
      sc13Error = err.message;
    }

    assert(sc13Error !== null, "Update rekening setelah PROCESSED melempar error");
    assert(
      sc13Error!.includes("selesai diproses"),
      `Pesan error sesuai: ${sc13Error}`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 14: Dua Admin Melakukan Approval Bersamaan (Concurrency)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 14: Dua Admin Melakukan Approval Bersamaan (Concurrency Lock) ---");
    // refund4 saat ini REQUESTED dan rekeningnya sudah lengkap
    const approvePromises = [
      approveTripRefund(testAdmin1.id, { refundId: refund4Id, adminNotes: "Admin 1 Approval" }),
      approveTripRefund(testAdmin2.id, { refundId: refund4Id, adminNotes: "Admin 2 Approval" }),
    ];

    const concResults = await Promise.allSettled(approvePromises);
    const fulfilled = concResults.filter((r) => r.status === "fulfilled");
    const rejected = concResults.filter((r) => r.status === "rejected");

    assert(fulfilled.length === 1, "Tepat 1 admin berhasil menyetujui tiket");
    assert(rejected.length === 1, "Tepat 1 admin ditolak karena tiket sudah tidak REQUESTED");

    const ref4DbAfter = await prisma.tripRefund.findUnique({ where: { id: refund4Id } });
    assert(ref4DbAfter?.status === "APPROVED", "Status tiket di DB adalah APPROVED");

    // -------------------------------------------------------------------------
    // SKENARIO 15: Dua Admin Melakukan Process Bersamaan (Concurrency)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 15: Dua Admin Melakukan Process Bersamaan (Concurrency Lock) ---");
    // refund4 saat ini APPROVED. Dua admin mencoba memproses transfer secara paralel:
    const processPromises = [
      processTripRefund(testAdmin1.id, {
        refundId: refund4Id,
        transferProofUrl: "https://example.com/proof1.jpg",
        adminNotes: "Admin 1 transfer",
      }),
      processTripRefund(testAdmin2.id, {
        refundId: refund4Id,
        transferProofUrl: "https://example.com/proof2.jpg",
        adminNotes: "Admin 2 transfer",
      }),
    ];

    const procConcResults = await Promise.allSettled(processPromises);
    const procFulfilled = procConcResults.filter((r) => r.status === "fulfilled");
    const procRejected = procConcResults.filter((r) => r.status === "rejected");

    assert(procFulfilled.length === 1, "Tepat 1 admin berhasil memproses disbursement");
    assert(procRejected.length === 1, "Tepat 1 admin ditolak karena tiket sudah tidak APPROVED");

    const ref4DbFinal = await prisma.tripRefund.findUnique({ where: { id: refund4Id } });
    assert(ref4DbFinal?.status === "PROCESSED", "Status final tiket adalah PROCESSED");

    // -------------------------------------------------------------------------
    // SKENARIO 16: Verifikasi Integritas Nominal & getAdminTripRefunds Query
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 16: Verifikasi Invarian Finansial & Query Admin Refunds ---");
    // 16a. Invarian validateRefundAmounts
    const inv1 = validateRefundAmounts({
      requestedAmount: 500000,
      approvedAmount: 400000,
      processedAmount: 400000,
    });
    assert(inv1.isValid === true, "Invarian proc <= app <= req valid");

    const inv2 = validateRefundAmounts({
      requestedAmount: 500000,
      approvedAmount: 400000,
      processedAmount: 450000,
    });
    assert(inv2.isValid === false, "Invarian proc > app terdeteksi tidak valid");

    // 16b. getAdminTripRefunds query verification
    const adminList = await getAdminTripRefunds({
      page: 1,
      perPage: 10,
    });

    assert(adminList.refunds.length > 0, "getAdminTripRefunds berhasil mengambil data refund");
    assert(adminList.pagination.total >= 4, "Pagination total mencatat minimal 4 tiket");

    // Cari refund1 di dalam hasil
    const r1Found = adminList.refunds.find((r) => r.id === refund1Id);
    assert(r1Found !== undefined, "Refund 1 ditemukan dalam daftar query admin");
    assert(r1Found?.booking?.orderNumber !== undefined, "Relasi booking.orderNumber disertakan");
    assert(r1Found?.approvedBy?.name === "Admin Supervisor 1", "Relasi approvedBy disertakan");
    assert(r1Found?.processedBy?.name === "Finance Officer 2", "Relasi processedBy disertakan");

    // Test filter status
    const processedOnly = await getAdminTripRefunds({ status: "PROCESSED" });
    assert(
      processedOnly.refunds.every((r) => r.status === "PROCESSED"),
      "Filter status PROCESSED hanya mengembalikan status PROCESSED"
    );

    const rejectedOnly = await getAdminTripRefunds({ status: "REJECTED" });
    assert(
      rejectedOnly.refunds.every((r) => r.status === "REJECTED"),
      "Filter status REJECTED hanya mengembalikan status REJECTED"
    );

    // Test search orderNumber
    const searchResult = await getAdminTripRefunds({ search: booking1.orderNumber });
    assert(searchResult.refunds.length === 1, "Pencarian nomor order mengembalikan tepat 1 hasil");
    assert(
      searchResult.refunds[0].booking.orderNumber === booking1.orderNumber,
      "Nomor order hasil pencarian sesuai"
    );

    console.log("\n======================================================================");
    console.log(`HASIL: ${passedAssertions} / ${totalAssertions} assertions PASSED`);
    console.log("======================================================================\n");
  } finally {
    console.log("--- Membersihkan Fixture Data Uji Lifecycle di Database ---");
    try {
      // Hapus data refund yang terkait trip uji ini
      const bookings = await prisma.tripBooking.findMany({
        where: { tripId: testTrip.id },
        select: { id: true },
      });
      const bookingIds = bookings.map((b) => b.id);

      await prisma.tripRefund.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await prisma.tripPayment.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await prisma.tripBookingItem.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await prisma.tripBooking.deleteMany({ where: { id: { in: bookingIds } } });
      await prisma.tripSchedulePackage.deleteMany({ where: { scheduleId: schedule.id } });
      await prisma.tripSchedule.deleteMany({ where: { id: schedule.id } });
      await prisma.tripPackageTier.deleteMany({ where: { tripId: testTrip.id } });
      await prisma.trip.delete({ where: { id: testTrip.id } });
      await prisma.user.deleteMany({
        where: {
          id: { in: [testBuyer1.id, testBuyer2.id, testAdmin1.id, testAdmin2.id] },
        },
      });
      console.log("  ✓ Cleanup fixture pengujian berhasil.");
    } catch (cleanErr) {
      console.error("  ⚠ Gagal membersihkan sebagian data pengujian:", cleanErr);
    }
  }
}

runRefundLifecycleTests()
  .catch((err) => {
    console.error("Test Suite Gagal dengan Error Fatal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
