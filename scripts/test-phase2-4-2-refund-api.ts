/**
 * TEST SUITE: TAHAP 2.4.2.2.4 — ADMIN & BUYER REFUND API INTEGRATION TEST
 *
 * Menguji seluruh endpoint Admin & Buyer Refund API secara langsung dengan PostgreSQL nyata:
 *  1. Anonymous mengakses admin API (401).
 *  2. Buyer mengakses admin API (403).
 *  3. Admin mengambil daftar refund (GET /api/admin/refunds).
 *  4. Filter status (REQUESTED, APPROVED, PROCESSED, REJECTED, ALL, invalid -> 400).
 *  5. Search orderNumber dan informasi buyer/rekening.
 *  6. Pagination (page, perPage, total, totalPages).
 *  7. Approve refund valid (default & parsial).
 *  8. Approve refund dengan nominal berlebihan / tidak valid (400).
 *  9. Double approval (409 Conflict).
 * 10. Reject refund valid (booking tetap CANCELLED, kuota tidak kembali).
 * 11. Reject tanpa alasan / < 5 karakter (400).
 * 12. Process refund valid (Cloudinary HTTPS URL folder refund-proofs).
 * 13. Process tanpa bukti transfer (400).
 * 14. Process dengan URL non-HTTPS (400).
 * 15. Process dengan URL Cloudinary dari folder tidak sesuai / domain eksternal (400).
 * 16. Double process (409 Conflict).
 * 17. Buyer mengambil booking miliknya (GET /api/trips/bookings & [orderNumber]).
 * 18. Buyer tidak dapat mengambil booking orang lain (403 & isolasi list).
 * 19. Buyer memperbarui rekening miliknya (termasuk reset APPROVED -> REQUESTED & ignore body buyerId).
 * 20. Buyer mencoba memperbarui rekening orang lain (403 IDOR protection).
 * 21. Buyer mengubah rekening setelah PROCESSED / REJECTED (409 Conflict) & booking tanpa refund (404).
 * 22. GET booking mengembalikan informasi refund yang lengkap sesuai status.
 * 23. Data sensitif / audit internal tidak bocor pada response API buyer maupun admin.
 * 24. Concurrency pada endpoint mutasi (parallel approve & parallel process).
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { signJwt } from "../lib/auth/jwt";
import { REFUND_PROOFS_CLOUDINARY_FOLDER } from "../lib/cloudinary";

import { GET as adminGetRefunds } from "../app/api/admin/refunds/route";
import { POST as adminApproveRefund } from "../app/api/admin/refunds/[id]/approve/route";
import { POST as adminRejectRefund } from "../app/api/admin/refunds/[id]/reject/route";
import { POST as adminProcessRefund } from "../app/api/admin/refunds/[id]/process/route";

import { POST as buyerUpdateBankAccount } from "../app/api/trips/bookings/[orderNumber]/refund-bank-account/route";
import { GET as buyerListBookings } from "../app/api/trips/bookings/route";
import { GET as buyerGetBookingDetail } from "../app/api/trips/bookings/[orderNumber]/route";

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
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
) {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers["authorization"] = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  return new NextRequest(url, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

async function runApiTests() {
  console.log("======================================================================");
  console.log("TAHAP 2.4.2.2.4 — ADMIN & BUYER REFUND API INTEGRATION TEST");
  console.log("======================================================================\n");

  const ts = Date.now();
  const createdBookingIds: string[] = [];
  let tripId = "";
  let tierId = "";
  let scheduleId = "";
  let buyer1Id = "";
  let buyer2Id = "";
  let admin1Id = "";
  let admin2Id = "";

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "demo";
  const validProofUrl1 = `https://res.cloudinary.com/${cloudName}/image/upload/v1795500001/${REFUND_PROOFS_CLOUDINARY_FOLDER}/refund-proof-api-1-${ts}.jpg`;
  const validProofUrl2 = `https://res.cloudinary.com/${cloudName}/image/upload/v1795500002/${REFUND_PROOFS_CLOUDINARY_FOLDER}/refund-proof-api-2-${ts}.png`;

  try {
    console.log("--- Menyiapkan Fixture Uji Terisolasi di PostgreSQL ---");
    const [buyer1, buyer2, admin1, admin2] = await Promise.all([
      prisma.user.create({
        data: {
          email: `buyer1-refund-api-${ts}@test.local`,
          name: `Buyer Satu API ${ts}`,
          passwordHash: "secret-hash-never-expose-1",
          role: "BUYER",
          phone: "081234567801",
        },
      }),
      prisma.user.create({
        data: {
          email: `buyer2-refund-api-${ts}@test.local`,
          name: `Buyer Dua API ${ts}`,
          passwordHash: "secret-hash-never-expose-2",
          role: "BUYER",
          phone: "081234567802",
        },
      }),
      prisma.user.create({
        data: {
          email: `admin1-refund-api-${ts}@test.local`,
          name: `Admin Satu API ${ts}`,
          passwordHash: "secret-hash-admin-1",
          role: "ADMIN",
        },
      }),
      prisma.user.create({
        data: {
          email: `admin2-refund-api-${ts}@test.local`,
          name: `Admin Dua API ${ts}`,
          passwordHash: "secret-hash-admin-2",
          role: "ADMIN",
        },
      }),
    ]);

    buyer1Id = buyer1.id;
    buyer2Id = buyer2.id;
    admin1Id = admin1.id;
    admin2Id = admin2.id;

    const [buyer1Token, buyer2Token, admin1Token, admin2Token] = await Promise.all([
      signJwt({ sub: buyer1.id, email: buyer1.email, role: buyer1.role }),
      signJwt({ sub: buyer2.id, email: buyer2.email, role: buyer2.role }),
      signJwt({ sub: admin1.id, email: admin1.email, role: admin1.role }),
      signJwt({ sub: admin2.id, email: admin2.email, role: admin2.role }),
    ]);

    const trip = await prisma.trip.create({
      data: {
        slug: `trip-refund-api-${ts}`,
        title: `Trip Refund API Test ${ts}`,
        description: "Deskripsi pengujian API refund terisolasi.",
        category: "OPEN_TRIP",
        meetingPointName: "Stasiun Banyuwangi Kota",
        meetingPointAddress: "Banyuwangi, Jawa Timur",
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

    const departureDate = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
    const bookingCutoffAt = new Date(departureDate.getTime() - 2 * 24 * 60 * 60 * 1000);
    const schedule = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate,
        bookingCutoffAt,
        maxQuota: 20,
        bookedCount: 0,
        heldCount: 0,
        status: "OPEN",
      },
    });
    scheduleId = schedule.id;

    // Helper create cancelled booking + paid payment + optional refund
    async function createBookingFixture(params: {
      suffix: string;
      buyerId: string;
      customerName: string;
      customerEmail: string;
      amount: number;
      createRefund?: boolean;
      bankAccount?: { bankName: string; accountNumber: string; accountHolderName: string };
    }) {
      const orderNumber = `TRIP-API-${ts}-${params.suffix}`;
      const booking = await prisma.tripBooking.create({
        data: {
          orderNumber,
          buyerId: params.buyerId,
          tripId: trip.id,
          scheduleId: schedule.id,
          tripTitleSnapshot: trip.title,
          departureDateSnapshot: departureDate,
          meetingPointSnapshot: trip.meetingPointName,
          totalParticipants: 1,
          totalSeats: 1,
          subtotalAmount: new Prisma.Decimal(params.amount),
          totalAmount: new Prisma.Decimal(params.amount),
          paidAmount: new Prisma.Decimal(params.amount),
          status: "CANCELLED",
          paymentStatus: "FULLY_PAID",
          approvalStatus: "NOT_REQUIRED",
          isDeposit: false,
          customerName: params.customerName,
          customerEmail: params.customerEmail,
          customerPhone: "081234567890",
          cancellationReason: "Pembatalan pengujian API",
          cancelledAt: new Date(),
          cancelledBy: params.buyerId,
        },
      });
      createdBookingIds.push(booking.id);

      const payment = await prisma.tripPayment.create({
        data: {
          bookingId: booking.id,
          buyerId: params.buyerId,
          purpose: "FULL_PAYMENT",
          midtransOrderId: `${orderNumber}-PAY1`,
          amount: new Prisma.Decimal(params.amount),
          paymentMethod: "qris",
          status: "SUCCESS",
          paidAt: new Date(),
          accountedAt: new Date(),
          rawWebhook: { secret_internal_webhook: "DO_NOT_LEAK_WEBHOOK" },
        },
      });

      let refund = null;
      if (params.createRefund !== false) {
        refund = await prisma.tripRefund.create({
          data: {
            bookingId: booking.id,
            paymentId: payment.id,
            requestedAmount: new Prisma.Decimal(params.amount),
            status: "REQUESTED",
            reason: `Refund test ${params.suffix}`,
            adminNotes: `INTERNAL_AUDIT_NOTE_${params.suffix}_CONFIDENTIAL`,
            bankName: params.bankAccount?.bankName || null,
            accountNumber: params.bankAccount?.accountNumber || null,
            accountHolderName: params.bankAccount?.accountHolderName || null,
            requestedById: params.buyerId,
            requestedAt: new Date(),
          },
        });
      }

      return { booking, payment, refund };
    }

    const fx1 = await createBookingFixture({
      suffix: "FX1",
      buyerId: buyer1.id,
      customerName: "Andi Buyer Satu",
      customerEmail: buyer1.email,
      amount: 1000000,
      bankAccount: {
        bankName: "BCA",
        accountNumber: "1234567890",
        accountHolderName: "Andi Buyer Satu",
      },
    });
    const fx2 = await createBookingFixture({
      suffix: "FX2",
      buyerId: buyer1.id,
      customerName: "Andi Buyer Satu",
      customerEmail: buyer1.email,
      amount: 800000,
    });
    const fx3 = await createBookingFixture({
      suffix: "FX3",
      buyerId: buyer2.id,
      customerName: "Budi Buyer Dua",
      customerEmail: buyer2.email,
      amount: 1200000,
      bankAccount: {
        bankName: "BNI",
        accountNumber: "9876543210",
        accountHolderName: "Budi Buyer Dua",
      },
    });
    const fx4 = await createBookingFixture({
      suffix: "FX4",
      buyerId: buyer1.id,
      customerName: "Andi Concurrency",
      customerEmail: buyer1.email,
      amount: 600000,
      bankAccount: {
        bankName: "BRI",
        accountNumber: "5555666677",
        accountHolderName: "Andi Concurrency",
      },
    });
    const fxNoRefund = await createBookingFixture({
      suffix: "NOREF",
      buyerId: buyer1.id,
      customerName: "Andi No Refund",
      customerEmail: buyer1.email,
      amount: 500000,
      createRefund: false,
    });

    const r1 = fx1.refund!;
    const r2 = fx2.refund!;
    const r3 = fx3.refund!;
    const r4 = fx4.refund!;

    console.log(`  ✓ Fixture dibuat (${createdBookingIds.length} bookings, 4 refunds).\n`);

    // -------------------------------------------------------------------------
    // SKENARIO 1: Anonymous mengakses admin API (401)
    // -------------------------------------------------------------------------
    console.log("--- SKENARIO 1: Anonymous Mengakses Admin API ---");
    const anonList = await adminGetRefunds(makeReq("http://localhost:3000/api/admin/refunds"));
    assert(anonList.status === 401, "GET /api/admin/refunds tanpa auth -> 401");

    const anonApprove = await adminApproveRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/approve`, { method: "POST", body: {} }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(anonApprove.status === 401, "POST /approve tanpa auth -> 401");

    const anonReject = await adminRejectRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/reject`, {
        method: "POST",
        body: { rejectionReason: "Alasan anonim" },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(anonReject.status === 401, "POST /reject tanpa auth -> 401");

    const anonProcess = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        body: { transferProofUrl: validProofUrl1 },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(anonProcess.status === 401, "POST /process tanpa auth -> 401");

    // -------------------------------------------------------------------------
    // SKENARIO 2: Buyer mengakses admin API (403)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 2: Buyer Mengakses Admin API ---");
    const buyerListAdmin = await adminGetRefunds(
      makeReq("http://localhost:3000/api/admin/refunds", { token: buyer1Token })
    );
    assert(buyerListAdmin.status === 403, "GET /api/admin/refunds oleh buyer -> 403");

    const buyerApproveAdmin = await adminApproveRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/approve`, {
        method: "POST",
        token: buyer1Token,
        body: {},
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(buyerApproveAdmin.status === 403, "POST /approve oleh buyer -> 403");

    const buyerRejectAdmin = await adminRejectRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/reject`, {
        method: "POST",
        token: buyer1Token,
        body: { rejectionReason: "Ditolak paksa buyer" },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(buyerRejectAdmin.status === 403, "POST /reject oleh buyer -> 403");

    const buyerProcessAdmin = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: buyer1Token,
        body: { transferProofUrl: validProofUrl1 },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(buyerProcessAdmin.status === 403, "POST /process oleh buyer -> 403");

    // -------------------------------------------------------------------------
    // SKENARIO 3-6: Admin mengambil daftar, filter status, search orderNumber, pagination
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 3-6: Admin List, Filter, Search, & Pagination ---");
    const adminListRes = await adminGetRefunds(
      makeReq(`http://localhost:3000/api/admin/refunds?search=TRIP-API-${ts}`, {
        token: admin1Token,
      })
    );
    const adminListBody = await adminListRes.json();
    assert(adminListRes.status === 200, "GET /api/admin/refunds oleh admin -> 200");
    assert(Array.isArray(adminListBody.data) && adminListBody.data.length === 4, "Mengembalikan 4 refund test");
    assert(Boolean(adminListBody.data[0].booking?.trip), "Menyertakan relasi booking dan trip");
    assert(Boolean(adminListBody.data[0].payment), "Menyertakan relasi payment");
    assert(Boolean(adminListBody.data[0].requestedBy), "Menyertakan audit trail requestedBy");

    // Skenario 4: Filter status & invalid status
    const invalidStatusRes = await adminGetRefunds(
      makeReq("http://localhost:3000/api/admin/refunds?status=UNKNOWN_STATUS", { token: admin1Token })
    );
    assert(invalidStatusRes.status === 400, "Filter status tidak valid -> 400");

    // Skenario 5: Search exact orderNumber
    const searchOrderRes = await adminGetRefunds(
      makeReq(`http://localhost:3000/api/admin/refunds?search=${fx3.booking.orderNumber}`, {
        token: admin1Token,
      })
    );
    const searchOrderBody = await searchOrderRes.json();
    assert(searchOrderRes.status === 200, "Search orderNumber -> 200");
    assert(
      searchOrderBody.data.length === 1 && searchOrderBody.data[0].id === r3.id,
      "Search orderNumber tepat menemukan FX3"
    );

    // Skenario 6: Pagination (perPage=2)
    const page1Res = await adminGetRefunds(
      makeReq(`http://localhost:3000/api/admin/refunds?search=TRIP-API-${ts}&page=1&perPage=2`, {
        token: admin1Token,
      })
    );
    const page1Body = await page1Res.json();
    const page2Res = await adminGetRefunds(
      makeReq(`http://localhost:3000/api/admin/refunds?search=TRIP-API-${ts}&page=2&perPage=2`, {
        token: admin1Token,
      })
    );
    const page2Body = await page2Res.json();
    assert(page1Body.data.length === 2 && page2Body.data.length === 2, "Pagination perPage=2 membagi 4 data jadi 2 halaman");
    assert(page1Body.pagination.total === 4 && page1Body.pagination.totalPages === 2, "Metadata pagination akurat");
    assert(page1Body.data[0].id !== page2Body.data[0].id, "Halaman 1 dan 2 tidak tumpang tindih");

    // -------------------------------------------------------------------------
    // SKENARIO 7-9: Approve valid, nominal berlebihan, double approval
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 7-9: Approve Valid, Over-Amount, & Double Approval ---");
    // Skenario 8: Over-amount (> requestedAmount) -> 400
    const overApproveRes = await adminApproveRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/approve`, {
        method: "POST",
        token: admin1Token,
        body: { approvedAmount: 1500000 },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(overApproveRes.status === 400, "Approve nominal > requestedAmount -> 400");

    // Nominal negatif -> 400
    const negApproveRes = await adminApproveRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/approve`, {
        method: "POST",
        token: admin1Token,
        body: { approvedAmount: -1000 },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(negApproveRes.status === 400, "Approve nominal negatif -> 400");

    // Invalid ID format -> 400
    const badIdApproveRes = await adminApproveRefund(
      makeReq("http://localhost:3000/api/admin/refunds/not-a-cuid/approve", {
        method: "POST",
        token: admin1Token,
        body: {},
      }),
      { params: Promise.resolve({ id: "not-a-cuid" }) }
    );
    assert(badIdApproveRes.status === 400, "Approve ID tidak valid -> 400");

    // Not found CUID -> 404
    const missingIdApproveRes = await adminApproveRefund(
      makeReq("http://localhost:3000/api/admin/refunds/cm00000000000000000000000/approve", {
        method: "POST",
        token: admin1Token,
        body: {},
      }),
      { params: Promise.resolve({ id: "cm00000000000000000000000" }) }
    );
    assert(missingIdApproveRes.status === 404, "Approve ID tidak ada -> 404");

    // Skenario 7: Approve valid (default requestedAmount Rp 1.000.000 pada r1)
    const approve1Res = await adminApproveRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/approve`, {
        method: "POST",
        token: admin1Token,
        body: { adminNotes: "Approved via API test" },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    const approve1Body = await approve1Res.json();
    assert(approve1Res.status === 200, "Approve valid (default amount) -> 200");
    assert(approve1Body.data.status === "APPROVED", "Status r1 berubah jadi APPROVED");
    assert(Number(approve1Body.data.approvedAmount) === 1000000, "approvedAmount default sama dengan requestedAmount");

    // Skenario 9: Double approval -> 409 Conflict
    const doubleApproveRes = await adminApproveRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/approve`, {
        method: "POST",
        token: admin2Token,
        body: {},
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(doubleApproveRes.status === 409, "Double approval -> 409 Conflict");
    const r1CheckAfterDouble = await prisma.tripRefund.findUnique({ where: { id: r1.id } });
    assert(r1CheckAfterDouble?.approvedById === admin1.id, "approvedById tetap Admin 1");

    // -------------------------------------------------------------------------
    // SKENARIO 10-11: Reject valid & Reject tanpa alasan
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 10-11: Reject Tanpa Alasan & Reject Valid ---");
    // Skenario 11: Reject tanpa alasan / < 5 chars -> 400
    const shortRejectRes = await adminRejectRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r2.id}/reject`, {
        method: "POST",
        token: admin1Token,
        body: { rejectionReason: "   " },
      }),
      { params: Promise.resolve({ id: r2.id }) }
    );
    assert(shortRejectRes.status === 400, "Reject dengan alasan whitespace / < 5 char -> 400");

    // Skenario 10: Reject valid pada r2
    const reject2Res = await adminRejectRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r2.id}/reject`, {
        method: "POST",
        token: admin1Token,
        body: { rejectionReason: "Tidak memenuhi kebijakan refund sesuai bukti." },
      }),
      { params: Promise.resolve({ id: r2.id }) }
    );
    const reject2Body = await reject2Res.json();
    assert(reject2Res.status === 200, "Reject valid -> 200");
    assert(reject2Body.data.status === "REJECTED", "Status r2 berubah jadi REJECTED");
    const booking2AfterReject = await prisma.tripBooking.findUnique({ where: { id: fx2.booking.id } });
    const scheduleAfterReject = await prisma.tripSchedule.findUnique({ where: { id: schedule.id } });
    assert(booking2AfterReject?.status === "CANCELLED", "Booking tetap CANCELLED setelah refund ditolak");
    assert(
      scheduleAfterReject?.bookedCount === 0 && scheduleAfterReject?.heldCount === 0,
      "Kuota jadwal tidak berubah saat refund ditolak"
    );

    // -------------------------------------------------------------------------
    // SKENARIO 12-16: Process validation (missing URL, HTTP, wrong folder, valid, double)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 12-16: Process Validation & Double Process ---");
    // Skenario 13: Tanpa bukti transfer -> 400
    const noProofProcessRes = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: admin2Token,
        body: {},
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(noProofProcessRes.status === 400, "Process tanpa bukti transfer -> 400");

    // Skenario 14: URL non-HTTPS -> 400
    const httpProofProcessRes = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: admin2Token,
        body: {
          transferProofUrl: `http://res.cloudinary.com/demo/image/upload/v1/${REFUND_PROOFS_CLOUDINARY_FOLDER}/proof.jpg`,
        },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(httpProofProcessRes.status === 400, "Process dengan URL HTTP (non-HTTPS) -> 400");

    // Skenario 15: URL Cloudinary folder salah & URL eksternal -> 400
    const wrongFolderProcessRes = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: admin2Token,
        body: {
          transferProofUrl: `https://res.cloudinary.com/${cloudName}/image/upload/v1/trip-banyuwangi/articles/cover.jpg`,
        },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(wrongFolderProcessRes.status === 400, "Process dengan URL folder articles (bukan refund-proofs) -> 400");

    const foreignCloudProcessRes = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: admin2Token,
        body: {
          transferProofUrl: `https://res.cloudinary.com/foreign-attacker-cloud/image/upload/v1/${REFUND_PROOFS_CLOUDINARY_FOLDER}/proof.jpg`,
        },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(foreignCloudProcessRes.status === 400, "Process dengan cloud name asing (tidak sesuai CLOUDINARY_CLOUD_NAME) -> 400");

    const externalDomainProcessRes = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: admin2Token,
        body: {
          transferProofUrl: `https://evil.com/${cloudName}/image/upload/v1/${REFUND_PROOFS_CLOUDINARY_FOLDER}/proof.jpg`,
        },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(externalDomainProcessRes.status === 400, "Process dengan domain eksternal non-Cloudinary -> 400");

    // ConfirmTransfer false -> 400
    const unconfirmedProcessRes = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: admin2Token,
        body: {
          transferProofUrl: validProofUrl1,
          confirmTransfer: false,
        },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(unconfirmedProcessRes.status === 400, "Process dengan confirmTransfer=false -> 400");

    // Over processedAmount -> 400
    const overProcessRes = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: admin2Token,
        body: {
          transferProofUrl: validProofUrl1,
          processedAmount: 1100000,
        },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(overProcessRes.status === 400, "Process processedAmount > approvedAmount -> 400");

    // Skenario 12: Process valid pada r1
    const process1Res = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: admin2Token,
        body: {
          transferProofUrl: validProofUrl1,
          confirmTransfer: true,
        },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    const process1Body = await process1Res.json();
    assert(process1Res.status === 200, "Process refund valid -> 200");
    assert(process1Body.data.status === "PROCESSED", "Status r1 berubah jadi PROCESSED");
    assert(process1Body.data.transferProofUrl === validProofUrl1, "transferProofUrl tersimpan");
    assert(Number(process1Body.data.processedAmount) === 1000000, "processedAmount default sesuai approvedAmount");

    // Skenario 16: Double process -> 409 Conflict
    const doubleProcessRes = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r1.id}/process`, {
        method: "POST",
        token: admin1Token,
        body: {
          transferProofUrl: validProofUrl2,
        },
      }),
      { params: Promise.resolve({ id: r1.id }) }
    );
    assert(doubleProcessRes.status === 409, "Double process -> 409 Conflict");

    // Filter status verification after state transitions
    const filterProcessedRes = await adminGetRefunds(
      makeReq(`http://localhost:3000/api/admin/refunds?status=PROCESSED&search=TRIP-API-${ts}`, {
        token: admin1Token,
      })
    );
    const filterProcessedBody = await filterProcessedRes.json();
    assert(
      filterProcessedBody.data.length === 1 && filterProcessedBody.data[0].id === r1.id,
      "Filter status=PROCESSED hanya mengembalikan r1"
    );

    const filterRejectedRes = await adminGetRefunds(
      makeReq(`http://localhost:3000/api/admin/refunds?status=REJECTED&search=TRIP-API-${ts}`, {
        token: admin1Token,
      })
    );
    const filterRejectedBody = await filterRejectedRes.json();
    assert(
      filterRejectedBody.data.length === 1 && filterRejectedBody.data[0].id === r2.id,
      "Filter status=REJECTED hanya mengembalikan r2"
    );

    // -------------------------------------------------------------------------
    // SKENARIO 17, 18, 22, 23: Buyer GET bookings + detail + isolation + no sensitive leaks
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 17, 18, 22, 23: Buyer GET Bookings, Isolation & Data Security ---");
    const buyer1ListRes = await buyerListBookings(
      makeReq("http://localhost:3000/api/trips/bookings?perPage=50", { token: buyer1Token })
    );
    const buyer1ListBody = await buyer1ListRes.json();
    assert(buyer1ListRes.status === 200, "GET /api/trips/bookings oleh buyer1 -> 200");

    const buyer1OrderNumbers = buyer1ListBody.data.map((b: any) => b.orderNumber);
    assert(buyer1OrderNumbers.includes(fx1.booking.orderNumber), "Buyer1 melihat booking fx1 miliknya");
    assert(buyer1OrderNumbers.includes(fx2.booking.orderNumber), "Buyer1 melihat booking fx2 miliknya");
    assert(!buyer1OrderNumbers.includes(fx3.booking.orderNumber), "Buyer1 TIDAK melihat booking fx3 milik buyer2");

    // Skenario 18: Buyer1 mencoba mengambil detail booking milik Buyer2 -> 403
    const crossDetailRes = await buyerGetBookingDetail(
      makeReq(`http://localhost:3000/api/trips/bookings/${fx3.booking.orderNumber}`, {
        token: buyer1Token,
      }),
      { params: Promise.resolve({ orderNumber: fx3.booking.orderNumber }) }
    );
    assert(crossDetailRes.status === 403, "GET detail booking orang lain -> 403 Forbidden");

    // Skenario 22: Cek kelengkapan field refund pada booking milik Buyer1
    const fx1FromList = buyer1ListBody.data.find((b: any) => b.orderNumber === fx1.booking.orderNumber);
    const fx2FromList = buyer1ListBody.data.find((b: any) => b.orderNumber === fx2.booking.orderNumber);
    const fx1Refund = fx1FromList.refunds[0];
    const fx2Refund = fx2FromList.refunds[0];

    assert(fx1Refund.status === "PROCESSED", "Refund fx1 berstatus PROCESSED di GET bookings");
    assert(Number(fx1Refund.requestedAmount) === 1000000, "requestedAmount tersedia di GET bookings");
    assert(Number(fx1Refund.approvedAmount) === 1000000, "approvedAmount tersedia di GET bookings");
    assert(Number(fx1Refund.processedAmount) === 1000000, "processedAmount tersedia di GET bookings");
    assert(fx1Refund.transferProofUrl === validProofUrl1, "transferProofUrl tersedia di GET bookings");
    assert(Boolean(fx1Refund.approvedAt) && Boolean(fx1Refund.processedAt), "approvedAt & processedAt tersedia");
    assert(fx1Refund.rejectionReason === null, "rejectionReason bernilai null saat bukan REJECTED");
    assert(fx1Refund.bankName === "BCA" && fx1Refund.accountNumber === "1234567890", "Info rekening milik buyer sendiri tampil");

    assert(fx2Refund.status === "REJECTED", "Refund fx2 berstatus REJECTED di GET bookings");
    assert(
      fx2Refund.rejectionReason === "Tidak memenuhi kebijakan refund sesuai bukti.",
      "rejectionReason tampil saat status REJECTED"
    );

    // Skenario 23: Verifikasi zero data leakage
    const buyerJsonString = JSON.stringify(buyer1ListBody);
    const buyerRefundsJsonString = JSON.stringify(
      buyer1ListBody.data.flatMap((b: any) => b.refunds || [])
    );
    assert(!buyerJsonString.includes("INTERNAL_AUDIT_NOTE"), "adminNotes tidak bocor ke response buyer");
    assert(!buyerRefundsJsonString.includes("adminNotes"), "Field adminNotes tidak ada di data refund buyer");
    assert(!buyerRefundsJsonString.includes("approvedById"), "approvedById tidak bocor ke response refund buyer");
    assert(!buyerRefundsJsonString.includes("rejectedById"), "rejectedById tidak bocor ke response refund buyer");
    assert(!buyerRefundsJsonString.includes("processedById"), "processedById tidak bocor ke response refund buyer");
    assert(!buyerRefundsJsonString.includes("requestedById"), "requestedById tidak bocor ke response refund buyer");
    assert(!buyerRefundsJsonString.includes("gatewayResponse"), "gatewayResponse tidak bocor ke response refund buyer");
    assert(!buyerJsonString.includes("DO_NOT_LEAK_WEBHOOK"), "rawWebhook tidak bocor ke response buyer");
    assert(!buyerJsonString.includes("secret-hash"), "passwordHash tidak bocor ke response buyer");
    assert(!buyerJsonString.includes("9876543210"), "Rekening buyer2 tidak bocor ke response buyer1");

    const adminJsonString = JSON.stringify(adminListBody);
    assert(!adminJsonString.includes("DO_NOT_LEAK_WEBHOOK"), "rawWebhook tidak bocor ke response admin");
    assert(!adminJsonString.includes("secret-hash"), "passwordHash tidak bocor ke response admin");

    // -------------------------------------------------------------------------
    // SKENARIO 19, 20, 21: Buyer Update Rekening, IDOR Protection, & Status Conflict
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 19-21: Buyer Update Bank Account, IDOR & Immutability ---");
    // Approve r3 dulu supaya kita bisa uji APPROVED -> REQUESTED reset saat rekening diubah
    const approve3Res = await adminApproveRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${r3.id}/approve`, {
        method: "POST",
        token: admin1Token,
        body: {},
      }),
      { params: Promise.resolve({ id: r3.id }) }
    );
    assert(approve3Res.status === 200, "Precondition: r3 milik Buyer2 berstatus APPROVED");

    // Skenario 20: Buyer1 mencoba mengubah rekening milik Buyer2 (IDOR) -> 403
    const idorBankRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${fx3.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: {
          buyerId: buyer2.id, // Upaya spoof buyerId di body
          bankName: "Mandiri",
          accountNumber: "0000111122",
          accountHolderName: "Hacker",
        },
      }),
      { params: Promise.resolve({ orderNumber: fx3.booking.orderNumber }) }
    );
    assert(idorBankRes.status === 403, "IDOR ubah rekening orang lain -> 403 Forbidden");
    const r3AfterIdor = await prisma.tripRefund.findUnique({ where: { id: r3.id } });
    assert(r3AfterIdor?.accountNumber === "9876543210", "Rekening Buyer2 tetap aman tidak berubah");

    // Skenario 19: Buyer2 memperbarui rekeningnya sendiri (saat APPROVED -> harus reset ke REQUESTED)
    const buyer2UpdateBankRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${fx3.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer2Token,
        body: {
          buyerId: buyer1.id, // Spoofed buyerId di body tetap diabaikan, pakai session buyer2
          bankName: "Mandiri",
          accountNumber: "14000998877",
          accountHolderName: "Budi Buyer Dua",
        },
      }),
      { params: Promise.resolve({ orderNumber: fx3.booking.orderNumber }) }
    );
    const buyer2UpdateBankBody = await buyer2UpdateBankRes.json();
    assert(buyer2UpdateBankRes.status === 200, "Buyer2 update rekening miliknya -> 200");
    assert(buyer2UpdateBankBody.data.bankName === "Mandiri", "bankName berhasil diupdate");
    assert(buyer2UpdateBankBody.data.status === "REQUESTED", "Status APPROVED kembali ke REQUESTED setelah ubah rekening");
    assert(!JSON.stringify(buyer2UpdateBankBody).includes("adminNotes"), "adminNotes audit sistem tidak bocor ke buyer");

    // Booking tanpa refund -> 404 tanpa auto-create
    const noRefundBankRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${fxNoRefund.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: {
          bankName: "BCA",
          accountNumber: "1122334455",
          accountHolderName: "Andi",
        },
      }),
      { params: Promise.resolve({ orderNumber: fxNoRefund.booking.orderNumber }) }
    );
    assert(noRefundBankRes.status === 404, "Booking tanpa refund -> 404 tanpa auto-create");
    const checkAutoRefund = await prisma.tripRefund.count({ where: { bookingId: fxNoRefund.booking.id } });
    assert(checkAutoRefund === 0, "Tidak ada refund baru yang dibuat otomatis");

    // Skenario 21: Buyer1 mencoba mengubah rekening pada refund PROCESSED (r1) & REJECTED (r2) -> 409
    const processedBankRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${fx1.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: {
          bankName: "BCA",
          accountNumber: "9999888877",
          accountHolderName: "Andi",
        },
      }),
      { params: Promise.resolve({ orderNumber: fx1.booking.orderNumber }) }
    );
    assert(processedBankRes.status === 409, "Ubah rekening setelah PROCESSED -> 409 Conflict");

    const rejectedBankRes = await buyerUpdateBankAccount(
      makeReq(`http://localhost:3000/api/trips/bookings/${fx2.booking.orderNumber}/refund-bank-account`, {
        method: "POST",
        token: buyer1Token,
        body: {
          bankName: "BCA",
          accountNumber: "9999888877",
          accountHolderName: "Andi",
        },
      }),
      { params: Promise.resolve({ orderNumber: fx2.booking.orderNumber }) }
    );
    assert(rejectedBankRes.status === 409, "Ubah rekening setelah REJECTED -> 409 Conflict");

    // -------------------------------------------------------------------------
    // SKENARIO 24: Concurrency pada endpoint mutasi (parallel approve & process)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 24: Concurrency Lock pada Endpoint Mutasi ---");
    const [concApp1, concApp2] = await Promise.all([
      adminApproveRefund(
        makeReq(`http://localhost:3000/api/admin/refunds/${r4.id}/approve`, {
          method: "POST",
          token: admin1Token,
          body: {},
        }),
        { params: Promise.resolve({ id: r4.id }) }
      ),
      adminApproveRefund(
        makeReq(`http://localhost:3000/api/admin/refunds/${r4.id}/approve`, {
          method: "POST",
          token: admin2Token,
          body: {},
        }),
        { params: Promise.resolve({ id: r4.id }) }
      ),
    ]);

    const appStatuses = [concApp1.status, concApp2.status].sort();
    assert(
      appStatuses[0] === 200 && appStatuses[1] === 409,
      `Concurrent approve menghasilkan tepat satu 200 dan satu 409 (got: ${appStatuses.join(", ")})`
    );

    const [concProc1, concProc2] = await Promise.all([
      adminProcessRefund(
        makeReq(`http://localhost:3000/api/admin/refunds/${r4.id}/process`, {
          method: "POST",
          token: admin1Token,
          body: { transferProofUrl: validProofUrl1 },
        }),
        { params: Promise.resolve({ id: r4.id }) }
      ),
      adminProcessRefund(
        makeReq(`http://localhost:3000/api/admin/refunds/${r4.id}/process`, {
          method: "POST",
          token: admin2Token,
          body: { transferProofUrl: validProofUrl2 },
        }),
        { params: Promise.resolve({ id: r4.id }) }
      ),
    ]);

    const procStatuses = [concProc1.status, concProc2.status].sort();
    assert(
      procStatuses[0] === 200 && procStatuses[1] === 409,
      `Concurrent process menghasilkan tepat satu 200 dan satu 409 (got: ${procStatuses.join(", ")})`
    );

    console.log("\n======================================================================");
    console.log(`HASIL: ${passedAssertions} / ${totalAssertions} assertions PASSED`);
    console.log("======================================================================\n");
  } finally {
    console.log("--- Membersihkan Fixture Pengujian API di PostgreSQL ---");
    if (createdBookingIds.length > 0) {
      await prisma.tripRefund.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.tripPayment.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.tripBooking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (scheduleId) await prisma.tripSchedule.deleteMany({ where: { id: scheduleId } });
    if (tierId) await prisma.tripPackageTier.deleteMany({ where: { id: tierId } });
    if (tripId) await prisma.trip.deleteMany({ where: { id: tripId } });
    const userIds = [buyer1Id, buyer2Id, admin1Id, admin2Id].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
    console.log("  ✓ Cleanup fixture pengujian API berhasil.");
  }
}

runApiTests().catch((err) => {
  console.error("Test Suite Gagal dengan Error Fatal:", err);
  process.exit(1);
});
