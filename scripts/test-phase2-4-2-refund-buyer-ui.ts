/**
 * TEST SUITE: TAHAP 2.4.2.2.6 — BUYER REFUND TRACKING UI & BANK FORM INTEGRATION
 *
 * Menguji kontrak UI + API buyer pada /account/bookings terhadap PostgreSQL nyata:
 * A. Data & Status:
 *    - Booking tanpa refund, Refund REQUESTED, APPROVED, PROCESSED, REJECTED
 * B. Form Rekening Refund:
 *    - Validasi client (validateBankAccountFields) & server (400) untuk field kosong / nomor invalid
 *    - Update rekening saat REQUESTED (200)
 *    - Update rekening saat APPROVED -> kembali REQUESTED (200)
 *    - Update rekening saat PROCESSED / REJECTED ditolak (409) & form terkunci di UI
 *    - Isolasi ownership buyer (403 IDOR)
 * C. Tampilan & Keamanan:
 *    - Data audit internal tidak terekspos pada endpoint buyer
 *    - Bukti transfer langsung dari API & tidak ada tombol upload/ubah bukti di UI buyer
 *    - Loading, error, empty state, pencegahan double submit, desktop & mobile layout
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { signJwt } from "../lib/auth/jwt";
import { REFUND_PROOFS_CLOUDINARY_FOLDER } from "../lib/cloudinary";

import { GET as buyerGetBookings } from "../app/api/trips/bookings/route";
import { GET as buyerGetBookingDetail } from "../app/api/trips/bookings/[orderNumber]/route";
import { POST as buyerUpdateBankAccount } from "../app/api/trips/bookings/[orderNumber]/refund-bank-account/route";

import {
  BUYER_REFUND_STATUS_META,
  canEditRefundBankAccount,
  validateBankAccountFields,
} from "../components/account/BuyerRefundSection";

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

function makeReq(
  url: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = {};
  if (options.token) headers["authorization"] = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(url, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

async function runBuyerUiTests() {
  console.log("======================================================================");
  console.log("TAHAP 2.4.2.2.6 — BUYER REFUND TRACKING UI & BANK FORM INTEGRATION TEST");
  console.log("======================================================================\n");

  const ts = Date.now();
  const createdBookingIds: string[] = [];
  let tripId = "";
  let tierId = "";
  let scheduleId = "";
  let buyer1Id = "";
  let buyer2Id = "";
  let adminId = "";

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "demo";
  const proofUrl = `https://res.cloudinary.com/${cloudName}/image/upload/v1796200001/${REFUND_PROOFS_CLOUDINARY_FOLDER}/buyer-proof-${ts}.jpg`;

  try {
    // -------------------------------------------------------------------------
    // BAGIAN 1: Validasi Form Helper, Status Label, & Keamanan Source Komponen UI
    // -------------------------------------------------------------------------
    console.log("--- BAGIAN 1: Validasi Helper Form, Status Label & Keamanan UI ---");
    assert(
      BUYER_REFUND_STATUS_META.REQUESTED.label === "Menunggu persetujuan admin",
      "Label REQUESTED sesuai spesifikasi"
    );
    assert(
      BUYER_REFUND_STATUS_META.APPROVED.label === "Refund disetujui, menunggu proses pencairan",
      "Label APPROVED sesuai spesifikasi"
    );
    assert(
      BUYER_REFUND_STATUS_META.PROCESSED.label === "Refund telah diproses admin",
      "Label PROCESSED sesuai spesifikasi"
    );
    assert(
      BUYER_REFUND_STATUS_META.REJECTED.label === "Pengajuan refund ditolak",
      "Label REJECTED sesuai spesifikasi"
    );

    assert(canEditRefundBankAccount("REQUESTED") === true, "REQUESTED mengizinkan edit rekening");
    assert(canEditRefundBankAccount("APPROVED") === true, "APPROVED mengizinkan edit rekening (dengan konfirmasi reset)");
    assert(canEditRefundBankAccount("PROCESSED") === false, "PROCESSED mengunci formulir rekening");
    assert(canEditRefundBankAccount("REJECTED") === false, "REJECTED mengunci formulir rekening");

    const validBankCheck = validateBankAccountFields({
      bankName: "BCA",
      accountNumber: "1234567890",
      accountHolderName: "Siti Aminah",
    });
    assert(validBankCheck.valid === true, "Data rekening valid lolos validator UI");

    const emptyBankCheck = validateBankAccountFields({
      bankName: " ",
      accountNumber: "",
      accountHolderName: "A",
    });
    assert(
      emptyBankCheck.valid === false &&
        Boolean(emptyBankCheck.errors.bankName) &&
        Boolean(emptyBankCheck.errors.accountNumber) &&
        Boolean(emptyBankCheck.errors.accountHolderName),
      "Field kosong / terlalu pendek menghasilkan pesan error per field"
    );

    const invalidNumCheck = validateBankAccountFields({
      bankName: "Mandiri",
      accountNumber: "1234ABC!",
      accountHolderName: "Siti Aminah",
    });
    assert(
      invalidNumCheck.valid === false && Boolean(invalidNumCheck.errors.accountNumber),
      "Nomor rekening berkarakter non-angka/strip ditolak validator UI"
    );

    const rootDir = path.resolve(__dirname, "..");
    const buyerPageSrc = fs.readFileSync(path.join(rootDir, "app/account/bookings/page.tsx"), "utf8");
    const refundSectionSrc = fs.readFileSync(
      path.join(rootDir, "components/account/BuyerRefundSection.tsx"),
      "utf8"
    );

    assert(
      !buyerPageSrc.includes("localStorage") && !refundSectionSrc.includes("localStorage"),
      "UI buyer tidak menyimpan token di localStorage"
    );
    assert(
      !refundSectionSrc.includes("adminId") && !refundSectionSrc.includes("buyerId"),
      "Form rekening tidak pernah mengirim userId/buyerId/adminId dari client"
    );
    assert(
      !refundSectionSrc.includes("/api/admin/refunds/upload") &&
        !refundSectionSrc.includes('type="file"'),
      "Buyer UI tidak memiliki tombol upload/ubah bukti transfer"
    );
    assert(
      refundSectionSrc.includes("confirmResetApproval"),
      "Form memiliki konfirmasi eksplisit saat mengubah rekening pada status APPROVED"
    );
    assert(
      refundSectionSrc.includes("disabled={submitting") &&
        refundSectionSrc.includes("if (submitting || !editable) return"),
      "Pencegahan double submit diterapkan saat pengiriman rekening"
    );
    assert(
      buyerPageSrc.includes("Gagal Memuat Pesanan") &&
        buyerPageSrc.includes("Coba Lagi") &&
        buyerPageSrc.includes("Belum Ada Riwayat Pemesanan"),
      "Loading, error state dengan tombol Coba Lagi, dan empty state tersedia"
    );
    assert(
      refundSectionSrc.includes("grid-cols-1 sm:grid-cols-3") &&
        refundSectionSrc.includes("break-all"),
      "Layout responsif mobile & desktop tersedia tanpa overflow"
    );

    // -------------------------------------------------------------------------
    // BAGIAN 2: Setup Fixture Nyata PostgreSQL (5 Kondisi Refund + Buyer Lain)
    // -------------------------------------------------------------------------
    console.log("\n--- BAGIAN 2: Setup Fixture Pengujian di PostgreSQL ---");
    const [buyer1, buyer2, admin] = await Promise.all([
      prisma.user.create({
        data: {
          email: `buyer1-ui-${ts}@test.local`,
          name: `Buyer UI Satu ${ts}`,
          passwordHash: "secret-buyer-hash-1",
          role: "BUYER",
          phone: "081300001111",
        },
      }),
      prisma.user.create({
        data: {
          email: `buyer2-ui-${ts}@test.local`,
          name: `Buyer UI Dua ${ts}`,
          passwordHash: "secret-buyer-hash-2",
          role: "BUYER",
          phone: "081300002222",
        },
      }),
      prisma.user.create({
        data: {
          email: `admin-ui-${ts}@test.local`,
          name: `Admin UI ${ts}`,
          passwordHash: "secret-admin-hash",
          role: "ADMIN",
        },
      }),
    ]);

    buyer1Id = buyer1.id;
    buyer2Id = buyer2.id;
    adminId = admin.id;

    const [buyer1Token, buyer2Token] = await Promise.all([
      signJwt({ sub: buyer1.id, email: buyer1.email, role: buyer1.role }),
      signJwt({ sub: buyer2.id, email: buyer2.email, role: buyer2.role }),
    ]);

    const trip = await prisma.trip.create({
      data: {
        slug: `trip-buyer-ui-${ts}`,
        title: `Trip Buyer Refund Tracking ${ts}`,
        description: "Deskripsi pengujian buyer refund UI.",
        category: "OPEN_TRIP",
        meetingPointName: "Stasiun Karangasem",
        meetingPointAddress: "Banyuwangi",
        coverImage: "https://res.cloudinary.com/demo/image/upload/v1/sample.jpg",
        status: "PUBLISHED",
      },
    });
    tripId = trip.id;

    const tier = await prisma.tripPackageTier.create({
      data: {
        tripId: trip.id,
        name: "Paket Reguler",
        pricingType: "PER_PERSON",
        basePrice: new Prisma.Decimal(1000000),
      },
    });
    tierId = tier.id;

    const departureDate = new Date(Date.now() + 25 * 24 * 60 * 60 * 1000);
    const schedule = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate,
        bookingCutoffAt: new Date(departureDate.getTime() - 2 * 24 * 60 * 60 * 1000),
        maxQuota: 20,
        bookedCount: 0,
        heldCount: 0,
        status: "OPEN",
      },
    });
    scheduleId = schedule.id;

    async function createFixture(params: {
      suffix: string;
      ownerId: string;
      status?: "REQUESTED" | "APPROVED" | "PROCESSED" | "REJECTED" | null;
      bank?: { bankName: string; accountNumber: string; accountHolderName: string } | null;
    }) {
      const orderNumber = `TRIP-BUI-${ts}-${params.suffix}`;
      const booking = await prisma.tripBooking.create({
        data: {
          orderNumber,
          buyerId: params.ownerId,
          tripId: trip.id,
          scheduleId: schedule.id,
          tripTitleSnapshot: trip.title,
          departureDateSnapshot: departureDate,
          meetingPointSnapshot: trip.meetingPointName,
          totalParticipants: 1,
          totalSeats: 1,
          subtotalAmount: new Prisma.Decimal(1000000),
          totalAmount: new Prisma.Decimal(1000000),
          paidAmount: new Prisma.Decimal(1000000),
          status: "CANCELLED",
          paymentStatus: "FULLY_PAID",
          approvalStatus: "NOT_REQUIRED",
          isDeposit: false,
          customerName: "Pembeli Pengujian",
          customerEmail: buyer1.email,
          customerPhone: "081300001111",
          cancellationReason: `Alasan batal ${params.suffix}`,
          cancelledAt: new Date(),
          cancelledBy: params.ownerId,
        },
      });
      createdBookingIds.push(booking.id);

      const payment = await prisma.tripPayment.create({
        data: {
          bookingId: booking.id,
          buyerId: params.ownerId,
          purpose: "FULL_PAYMENT",
          midtransOrderId: `${orderNumber}-PAY1`,
          amount: new Prisma.Decimal(1000000),
          paymentMethod: "qris",
          status: "SUCCESS",
          paidAt: new Date(),
          accountedAt: new Date(),
          rawWebhook: { internal_webhook_secret: "DO_NOT_EXPOSE_TO_BUYER" },
        },
      });

      let refund = null;
      if (params.status) {
        const now = new Date();
        refund = await prisma.tripRefund.create({
          data: {
            bookingId: booking.id,
            paymentId: payment.id,
            requestedAmount: new Prisma.Decimal(1000000),
            approvedAmount:
              params.status === "APPROVED" || params.status === "PROCESSED"
                ? new Prisma.Decimal(900000)
                : null,
            processedAmount:
              params.status === "PROCESSED" ? new Prisma.Decimal(900000) : null,
            status: params.status,
            reason: `Refund reason ${params.suffix}`,
            adminNotes: `INTERNAL_ADMIN_NOTE_${params.suffix}`,
            rejectionReason:
              params.status === "REJECTED"
                ? "Pengajuan tidak memenuhi syarat pembatalan."
                : null,
            transferProofUrl: params.status === "PROCESSED" ? proofUrl : null,
            bankName: params.bank?.bankName || null,
            accountNumber: params.bank?.accountNumber || null,
            accountHolderName: params.bank?.accountHolderName || null,
            requestedById: params.ownerId,
            approvedById:
              params.status === "APPROVED" || params.status === "PROCESSED"
                ? admin.id
                : null,
            rejectedById: params.status === "REJECTED" ? admin.id : null,
            processedById: params.status === "PROCESSED" ? admin.id : null,
            requestedAt: now,
            approvedAt:
              params.status === "APPROVED" || params.status === "PROCESSED"
                ? now
                : null,
            rejectedAt: params.status === "REJECTED" ? now : null,
            processedAt: params.status === "PROCESSED" ? now : null,
          },
        });
      }

      return { booking, refund };
    }

    const bNone = await createFixture({ suffix: "NONE", ownerId: buyer1.id, status: null });
    const bReq = await createFixture({ suffix: "REQ", ownerId: buyer1.id, status: "REQUESTED", bank: null });
    const bApp = await createFixture({
      suffix: "APP",
      ownerId: buyer1.id,
      status: "APPROVED",
      bank: { bankName: "BNI", accountNumber: "1122334455", accountHolderName: "Buyer Satu" },
    });
    const bProc = await createFixture({
      suffix: "PROC",
      ownerId: buyer1.id,
      status: "PROCESSED",
      bank: { bankName: "BCA", accountNumber: "7788990011", accountHolderName: "Buyer Satu" },
    });
    const bRej = await createFixture({
      suffix: "REJ",
      ownerId: buyer1.id,
      status: "REJECTED",
      bank: { bankName: "BRI", accountNumber: "6655443322", accountHolderName: "Buyer Satu" },
    });
    const bOther = await createFixture({
      suffix: "OTHER",
      ownerId: buyer2.id,
      status: "REQUESTED",
      bank: { bankName: "Mandiri", accountNumber: "9988776655", accountHolderName: "Buyer Dua" },
    });

    console.log("  ✓ Fixture 6 bookings (NONE, REQ, APP, PROC, REJ, OTHER) dibuat.\n");

    // -------------------------------------------------------------------------
    // BAGIAN 3: Verifikasi Response GET /api/trips/bookings (Semua Status + Keamanan)
    // -------------------------------------------------------------------------
    console.log("--- BAGIAN 3: GET /api/trips/bookings Data, Status & Sanitasi ---");
    const listRes = await buyerGetBookings(
      makeReq("http://localhost:3000/api/trips/bookings?perPage=20", { token: buyer1Token })
    );
    const listBody = await listRes.json();
    assert(listRes.status === 200, "GET /api/trips/bookings berhasil (200)");

    const byOrder = new Map<string, any>(
      listBody.data.map((b: any) => [b.orderNumber, b])
    );

    assert(byOrder.get(bNone.booking.orderNumber)?.refunds?.length === 0, "Booking tanpa refund mengembalikan refunds=[]");
    assert(byOrder.get(bReq.booking.orderNumber)?.refunds[0]?.status === "REQUESTED", "Status REQUESTED tersedia");
    assert(byOrder.get(bApp.booking.orderNumber)?.refunds[0]?.status === "APPROVED", "Status APPROVED tersedia");
    assert(byOrder.get(bProc.booking.orderNumber)?.refunds[0]?.status === "PROCESSED", "Status PROCESSED tersedia");
    assert(byOrder.get(bProc.booking.orderNumber)?.refunds[0]?.transferProofUrl === proofUrl, "transferProofUrl tersedia pada PROCESSED");
    assert(byOrder.get(bReq.booking.orderNumber)?.refunds[0]?.transferProofUrl === null, "transferProofUrl null pada REQUESTED");

    const rejItem = byOrder.get(bRej.booking.orderNumber)?.refunds[0];
    assert(rejItem?.status === "REJECTED", "Status REJECTED tersedia");
    assert(Boolean(rejItem?.rejectedAt), "rejectedAt tersedia saat status REJECTED");
    assert(
      rejItem?.rejectionReason === "Pengajuan tidak memenuhi syarat pembatalan.",
      "rejectionReason tersedia saat status REJECTED"
    );
    assert(byOrder.get(bApp.booking.orderNumber)?.refunds[0]?.rejectedAt === null, "rejectedAt bernilai null bila bukan REJECTED");
    assert(!byOrder.has(bOther.booking.orderNumber), "Booking milik buyer2 tidak muncul di list buyer1");

    const refundsSerialized = JSON.stringify(listBody.data.flatMap((b: any) => b.refunds || []));
    const fullSerialized = JSON.stringify(listBody);
    assert(!fullSerialized.includes("INTERNAL_ADMIN_NOTE"), "adminNotes internal tidak bocor");
    assert(!refundsSerialized.includes("approvedById"), "ID admin penyetuju tidak bocor");
    assert(!refundsSerialized.includes("rejectedById"), "ID admin penolak tidak bocor");
    assert(!refundsSerialized.includes("processedById"), "ID admin pemroses tidak bocor");
    assert(!fullSerialized.includes("DO_NOT_EXPOSE_TO_BUYER"), "rawWebhook tidak bocor");
    assert(!fullSerialized.includes("9988776655"), "Rekening buyer2 tidak bocor ke buyer1");

    // -------------------------------------------------------------------------
    // BAGIAN 4: Pengujian Form Rekening Endpoint (Valid, Invalid, Status Rules, IDOR)
    // -------------------------------------------------------------------------
    console.log("\n--- BAGIAN 4: Pengujian POST /refund-bank-account & Aturan Status ---");
    // 1. Field kosong ditolak 400
    const emptyRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${bReq.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: { bankName: "", accountNumber: "", accountHolderName: "" },
      }),
      { params: Promise.resolve({ orderNumber: bReq.booking.orderNumber }) }
    );
    assert(emptyRes.status === 400, "Field kosong ditolak server (400)");

    // 2. Nomor rekening invalid ditolak 400
    const badNumRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${bReq.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: { bankName: "BCA", accountNumber: "ABC-INVALID", accountHolderName: "Buyer Satu" },
      }),
      { params: Promise.resolve({ orderNumber: bReq.booking.orderNumber }) }
    );
    assert(badNumRes.status === 400, "Nomor rekening tidak valid ditolak server (400)");

    // 3. Booking tanpa refund ditolak 404 (tanpa auto-create)
    const noRefRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${bNone.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: { bankName: "BCA", accountNumber: "1234567890", accountHolderName: "Buyer Satu" },
      }),
      { params: Promise.resolve({ orderNumber: bNone.booking.orderNumber }) }
    );
    assert(noRefRes.status === 404, "Booking tanpa refund ditolak 404 tanpa auto-create");

    // 4. Update rekening saat REQUESTED -> 200 & tetap REQUESTED
    const updReqRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${bReq.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: {
          refundId: bReq.refund!.id,
          bankName: "Mandiri",
          accountNumber: "14000123456",
          accountHolderName: "Buyer Satu",
        },
      }),
      { params: Promise.resolve({ orderNumber: bReq.booking.orderNumber }) }
    );
    const updReqBody = await updReqRes.json();
    assert(
      updReqRes.status === 200 &&
        updReqBody.data.status === "REQUESTED" &&
        updReqBody.data.bankName === "Mandiri" &&
        updReqBody.data.accountNumber === "14000123456",
      "Update rekening saat REQUESTED berhasil (200) dan tetap REQUESTED"
    );

    // 5. Update rekening saat APPROVED -> 200 & status kembali REQUESTED
    const updAppRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${bApp.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: {
          refundId: bApp.refund!.id,
          bankName: "BCA",
          accountNumber: "5544332211",
          accountHolderName: "Buyer Satu Updated",
        },
      }),
      { params: Promise.resolve({ orderNumber: bApp.booking.orderNumber }) }
    );
    const updAppBody = await updAppRes.json();
    assert(
      updAppRes.status === 200 &&
        updAppBody.data.status === "REQUESTED" &&
        updAppBody.data.approvedAt === null &&
        updAppBody.data.approvedAmount === null,
      "Update rekening saat APPROVED berhasil dan status dikembalikan ke REQUESTED"
    );

    // 6. Update rekening saat PROCESSED ditolak 409
    const updProcRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${bProc.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: {
          refundId: bProc.refund!.id,
          bankName: "BNI",
          accountNumber: "9999000011",
          accountHolderName: "Buyer Satu",
        },
      }),
      { params: Promise.resolve({ orderNumber: bProc.booking.orderNumber }) }
    );
    assert(updProcRes.status === 409, "Update rekening saat PROCESSED ditolak (409 Conflict)");

    // 7. Update rekening saat REJECTED ditolak 409
    const updRejRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${bRej.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: {
          refundId: bRej.refund!.id,
          bankName: "BNI",
          accountNumber: "9999000011",
          accountHolderName: "Buyer Satu",
        },
      }),
      { params: Promise.resolve({ orderNumber: bRej.booking.orderNumber }) }
    );
    assert(updRejRes.status === 409, "Update rekening saat REJECTED ditolak (409 Conflict)");

    // 8. Isolasi IDOR: Buyer1 mengakses detail & update rekening booking Buyer2 -> 403
    const crossGetRes = await buyerGetBookingDetail(
      makeReq(`http://localhost:3000/api/trips/bookings/${bOther.booking.orderNumber}`, {
        token: buyer1Token,
      }),
      { params: Promise.resolve({ orderNumber: bOther.booking.orderNumber }) }
    );
    assert(crossGetRes.status === 403, "Buyer1 tidak dapat melihat detail booking milik Buyer2 (403)");

    const crossBankRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${bOther.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: {
          buyerId: buyer2.id,
          bankName: "BCA",
          accountNumber: "0000000000",
          accountHolderName: "Attacker",
        },
      }),
      { params: Promise.resolve({ orderNumber: bOther.booking.orderNumber }) }
    );
    assert(crossBankRes.status === 403, "Buyer1 tidak dapat mengubah rekening milik Buyer2 (403)");

    // Verifikasi Buyer2 masih melihat rekening aslinya
    const buyer2ListRes = await buyerGetBookings(
      makeReq("http://localhost:3000/api/trips/bookings?perPage=10", { token: buyer2Token })
    );
    const buyer2ListBody = await buyer2ListRes.json();
    assert(
      buyer2ListBody.data[0]?.refunds[0]?.accountNumber === "9988776655",
      "Rekening Buyer2 tidak tersentuh pasca percobaan IDOR"
    );

    console.log("\n======================================================================");
    console.log(`HASIL: ${passedAssertions} / ${totalAssertions} assertions PASSED`);
    console.log("======================================================================\n");
  } finally {
    console.log("--- Membersihkan Fixture Uji Buyer UI di PostgreSQL ---");
    if (createdBookingIds.length > 0) {
      await prisma.tripRefund.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.tripPayment.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.tripBooking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (scheduleId) await prisma.tripSchedule.deleteMany({ where: { id: scheduleId } });
    if (tierId) await prisma.tripPackageTier.deleteMany({ where: { id: tierId } });
    if (tripId) await prisma.trip.deleteMany({ where: { id: tripId } });
    const uIds = [buyer1Id, buyer2Id, adminId].filter(Boolean);
    if (uIds.length > 0) await prisma.user.deleteMany({ where: { id: { in: uIds } } });
    await prisma.$disconnect();
    console.log("  ✓ Cleanup fixture uji buyer UI berhasil.");
  }
}

runBuyerUiTests().catch((err) => {
  console.error("Test Suite Gagal:", err);
  process.exit(1);
});
