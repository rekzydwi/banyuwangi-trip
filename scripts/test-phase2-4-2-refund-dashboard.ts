/**
 * TEST SUITE: TAHAP 2.4.2.2.5 — ADMIN REFUND DASHBOARD & UI INTEGRATION
 *
 * Memverifikasi integrasi backend-frontend untuk /admin/refunds, AdminSidebar,
 * agregasi statistik global (counts), detail peserta, keamanan UI, serta alur
 * lengkap Approve, Reject, Upload, dan Process end-to-end terhadap PostgreSQL nyata.
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { v2 as cloudinary } from "cloudinary";
import { prisma } from "../lib/prisma";
import { signJwt } from "../lib/auth/jwt";
import { requireAdmin } from "../lib/auth";
import { REFUND_PROOFS_CLOUDINARY_FOLDER } from "../lib/cloudinary";

import { GET as adminGetRefunds } from "../app/api/admin/refunds/route";
import { POST as adminApproveRefund } from "../app/api/admin/refunds/[id]/approve/route";
import { POST as adminRejectRefund } from "../app/api/admin/refunds/[id]/reject/route";
import { POST as adminProcessRefund } from "../app/api/admin/refunds/[id]/process/route";
import { POST as adminUploadProof } from "../app/api/admin/refunds/upload/route";

import {
  REFUND_STATUS_BADGE,
  formatRupiah,
  formatDateTimeID,
  toNumericAmount,
} from "../app/admin/refunds/refund-types";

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

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06,
  0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44,
  0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d,
  0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
  0x60, 0x82,
]);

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

async function runDashboardTests() {
  console.log("======================================================================");
  console.log("TAHAP 2.4.2.2.5 — ADMIN REFUND DASHBOARD & UI INTEGRATION TEST");
  console.log("======================================================================\n");

  const ts = Date.now();
  const createdBookingIds: string[] = [];
  let tripId = "";
  let tierId = "";
  let scheduleId = "";
  let buyerId = "";
  let admin1Id = "";
  let admin2Id = "";

  const originalUploadStream = cloudinary.uploader.upload_stream;

  try {
    // -------------------------------------------------------------------------
    // BAGIAN 1: Verifikasi Struktur & Kontrak UI Admin Refunds (Static + Helpers)
    // -------------------------------------------------------------------------
    console.log("--- BAGIAN 1: Verifikasi UI Helpers, Sidebar & Keamanan Komponen ---");
    assert(formatRupiah(1500000).includes("1.500.000"), "formatRupiah memformat Rupiah Indonesia");
    assert(formatRupiah(null) === "-", "formatRupiah mengembalikan '-' untuk null");
    assert(toNumericAmount("750000") === 750000, "toNumericAmount mengonversi string desimal");
    assert(formatDateTimeID(null) === "-", "formatDateTimeID menangani null");

    assert(REFUND_STATUS_BADGE.REQUESTED.className.includes("amber"), "Badge REQUESTED bertema kuning/amber");
    assert(REFUND_STATUS_BADGE.APPROVED.className.includes("sky"), "Badge APPROVED bertema biru/sky");
    assert(REFUND_STATUS_BADGE.PROCESSED.className.includes("emerald"), "Badge PROCESSED bertema hijau/emerald");
    assert(REFUND_STATUS_BADGE.REJECTED.className.includes("rose"), "Badge REJECTED bertema merah/rose");

    const rootDir = path.resolve(__dirname, "..");
    const pageSrc = fs.readFileSync(path.join(rootDir, "app/admin/refunds/page.tsx"), "utf8");
    const clientSrc = fs.readFileSync(path.join(rootDir, "app/admin/refunds/AdminRefundsClient.tsx"), "utf8");
    const modalsSrc = fs.readFileSync(path.join(rootDir, "app/admin/refunds/RefundActionModals.tsx"), "utf8");
    const sidebarSrc = fs.readFileSync(path.join(rootDir, "components/admin/AdminSidebar.tsx"), "utf8");

    assert(pageSrc.includes("requireAdmin()"), "Halaman /admin/refunds dilindungi requireAdmin()");
    assert(pageSrc.includes('currentPath="/admin/refunds"'), "Halaman meneruskan currentPath='/admin/refunds' ke AdminSidebar");
    assert(sidebarSrc.includes('href: "/admin/refunds"'), "AdminSidebar memiliki link /admin/refunds");
    assert(sidebarSrc.includes("Manajemen Refund"), "AdminSidebar menampilkan label Manajemen Refund");

    assert(!clientSrc.includes("localStorage") && !modalsSrc.includes("localStorage"), "UI tidak menyimpan token/kredensial di localStorage");
    assert(!modalsSrc.includes("adminId"), "UI tidak pernah mengirim adminId dari client");
    assert(!clientSrc.includes("accountNumber") && !clientSrc.includes("bankName"), "Tabel utama tidak membocorkan nomor rekening buyer");
    assert(clientSrc.includes("hidden md:block") && clientSrc.includes("md:hidden"), "Layout responsif desktop & mobile tersedia");
    assert(clientSrc.includes("Coba Lagi") && clientSrc.includes("Belum ada pengajuan refund"), "Error state & empty state tersedia");
    assert(modalsSrc.includes("confirmTransfer: true"), "Modal process mengirim confirmTransfer: true");

    // -------------------------------------------------------------------------
    // BAGIAN 2: Menyiapkan Fixture & Pengujian Auth Guard Halaman
    // -------------------------------------------------------------------------
    console.log("\n--- BAGIAN 2: Verifikasi Auth Guard & Agregasi Data API Nyata ---");
    const [buyer, admin1, admin2] = await Promise.all([
      prisma.user.create({
        data: {
          email: `buyer-dash-${ts}@test.local`,
          name: `Buyer Dash ${ts}`,
          passwordHash: "dummy",
          role: "BUYER",
          phone: "081299990001",
        },
      }),
      prisma.user.create({
        data: {
          email: `admin1-dash-${ts}@test.local`,
          name: `Admin1 Dash ${ts}`,
          passwordHash: "dummy",
          role: "ADMIN",
        },
      }),
      prisma.user.create({
        data: {
          email: `admin2-dash-${ts}@test.local`,
          name: `Admin2 Dash ${ts}`,
          passwordHash: "dummy",
          role: "ADMIN",
        },
      }),
    ]);

    buyerId = buyer.id;
    admin1Id = admin1.id;
    admin2Id = admin2.id;

    const [buyerToken, admin1Token, admin2Token] = await Promise.all([
      signJwt({ sub: buyer.id, email: buyer.email, role: buyer.role }),
      signJwt({ sub: admin1.id, email: admin1.email, role: admin1.role }),
      signJwt({ sub: admin2.id, email: admin2.email, role: admin2.role }),
    ]);

    // Verifikasi requireAdmin() terhadap token ADMIN vs BUYER vs anonymous
    const verifiedAdmin = await requireAdmin(admin1Token);
    assert(verifiedAdmin.id === admin1.id && verifiedAdmin.role === "ADMIN", "ADMIN lolos proteksi halaman /admin/refunds");

    let buyerRejected = false;
    try {
      await requireAdmin(buyerToken);
    } catch (e) {
      buyerRejected = e instanceof Error && e.message === "FORBIDDEN_ADMIN";
    }
    assert(buyerRejected, "BUYER ditolak aksesnya ke halaman /admin/refunds (FORBIDDEN_ADMIN)");

    let anonRejected = false;
    try {
      await requireAdmin(undefined);
    } catch (e) {
      anonRejected = e instanceof Error && e.message === "UNAUTHORIZED";
    }
    assert(anonRejected, "Anonymous ditolak aksesnya (UNAUTHORIZED)");

    // Buat Trip, Tier, Schedule & 3 Pengajuan Refund untuk simulasi aksi dashboard
    const trip = await prisma.trip.create({
      data: {
        slug: `trip-dash-${ts}`,
        title: `Trip Dashboard Refund ${ts}`,
        description: "Deskripsi pengujian dashboard admin refund.",
        category: "OPEN_TRIP",
        meetingPointName: "Pelabuhan Ketapang",
        meetingPointAddress: "Banyuwangi",
        coverImage: "https://res.cloudinary.com/demo/image/upload/v1/sample.jpg",
        status: "PUBLISHED",
      },
    });
    tripId = trip.id;

    const tier = await prisma.tripPackageTier.create({
      data: {
        tripId: trip.id,
        name: "Paket Standard",
        pricingType: "PER_PERSON",
        basePrice: new Prisma.Decimal(500000),
      },
    });
    tierId = tier.id;

    const departureDate = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    const schedule = await prisma.tripSchedule.create({
      data: {
        tripId: trip.id,
        departureDate,
        bookingCutoffAt: new Date(departureDate.getTime() - 2 * 24 * 60 * 60 * 1000),
        maxQuota: 30,
        bookedCount: 0,
        heldCount: 0,
        status: "OPEN",
      },
    });
    scheduleId = schedule.id;

    async function seedRefundBooking(suffix: string, amount: number, participants: number) {
      const orderNumber = `TRIP-DASH-${ts}-${suffix}`;
      const booking = await prisma.tripBooking.create({
        data: {
          orderNumber,
          buyerId: buyer.id,
          tripId: trip.id,
          scheduleId: schedule.id,
          tripTitleSnapshot: trip.title,
          departureDateSnapshot: departureDate,
          meetingPointSnapshot: trip.meetingPointName,
          totalParticipants: participants,
          totalSeats: participants,
          subtotalAmount: new Prisma.Decimal(amount),
          totalAmount: new Prisma.Decimal(amount),
          paidAmount: new Prisma.Decimal(amount),
          status: "CANCELLED",
          paymentStatus: "FULLY_PAID",
          approvalStatus: "NOT_REQUIRED",
          isDeposit: false,
          customerName: `Pelanggan ${suffix}`,
          customerEmail: buyer.email,
          customerPhone: "081234567890",
          cancellationReason: `Pembatalan dashboard ${suffix}`,
          cancelledAt: new Date(),
          cancelledBy: buyer.id,
        },
      });
      createdBookingIds.push(booking.id);

      const payment = await prisma.tripPayment.create({
        data: {
          bookingId: booking.id,
          buyerId: buyer.id,
          purpose: "FULL_PAYMENT",
          midtransOrderId: `${orderNumber}-PAY1`,
          amount: new Prisma.Decimal(amount),
          paymentMethod: "qris",
          status: "SUCCESS",
          paidAt: new Date(),
          accountedAt: new Date(),
        },
      });

      const refund = await prisma.tripRefund.create({
        data: {
          bookingId: booking.id,
          paymentId: payment.id,
          requestedAmount: new Prisma.Decimal(amount),
          status: "REQUESTED",
          reason: `Alasan refund ${suffix}`,
          bankName: "BCA",
          accountNumber: "8800112233",
          accountHolderName: `Pelanggan ${suffix}`,
          requestedById: buyer.id,
          requestedAt: new Date(),
        },
      });

      return { booking, refund };
    }

    const dFull = await seedRefundBooking("FULL", 1000000, 2);
    const dPartial = await seedRefundBooking("PART", 1500000, 3);
    const dReject = await seedRefundBooking("REJ", 500000, 1);

    // -------------------------------------------------------------------------
    // BAGIAN 3: GET /api/admin/refunds (Counts, TotalParticipants, Filter, Search, Pagination)
    // -------------------------------------------------------------------------
    console.log("\n--- BAGIAN 3: List API, Global Counts, Filter, Search & Pagination ---");
    const listRes = await adminGetRefunds(
      makeReq(`http://localhost:3000/api/admin/refunds?search=TRIP-DASH-${ts}&page=1&perPage=2`, {
        token: admin1Token,
      })
    );
    const listBody = await listRes.json();

    assert(listRes.status === 200, "GET /api/admin/refunds sukses (200)");
    assert(listBody.data.length === 2, "Pagination perPage=2 mengembalikan 2 item pada halaman 1");
    assert(listBody.pagination.total === 3 && listBody.pagination.totalPages === 2, "Metadata pagination total=3, totalPages=2");
    assert(
      typeof listBody.counts?.all === "number" &&
        typeof listBody.counts?.requested === "number" &&
        typeof listBody.counts?.approved === "number" &&
        typeof listBody.counts?.processed === "number" &&
        typeof listBody.counts?.rejected === "number",
      "API mengembalikan agregasi counts seluruh status secara global"
    );
    assert(
      listBody.counts.all >= 3 && listBody.counts.requested >= 3,
      "Global counts tidak hanya menghitung halaman pagination saat ini"
    );
    assert(
      typeof listBody.data[0].booking.totalParticipants === "number",
      "Detail booking menyertakan totalParticipants untuk modal Detail Refund"
    );

    const searchEmptyRes = await adminGetRefunds(
      makeReq(`http://localhost:3000/api/admin/refunds?search=TIDAK-ADA-${ts}`, {
        token: admin1Token,
      })
    );
    const searchEmptyBody = await searchEmptyRes.json();
    assert(searchEmptyRes.status === 200 && searchEmptyBody.data.length === 0, "Empty state search mengembalikan array kosong");

    // -------------------------------------------------------------------------
    // BAGIAN 4: Approve Penuh, Approve Parsial, Reject Tanpa Alasan & Reject Valid
    // -------------------------------------------------------------------------
    console.log("\n--- BAGIAN 4: Approve Penuh, Parsial & Reject Flow ---");
    // 1. Approve Penuh pada dFull (1.000.000)
    const appFullRes = await adminApproveRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${dFull.refund.id}/approve`, {
        method: "POST",
        token: admin1Token,
        body: { approvedAmount: 1000000, adminNotes: "Approve penuh dashboard test" },
      }),
      { params: Promise.resolve({ id: dFull.refund.id }) }
    );
    const appFullBody = await appFullRes.json();
    assert(appFullRes.status === 200 && appFullBody.data.status === "APPROVED", "Approve penuh berhasil -> APPROVED");
    assert(Number(appFullBody.data.approvedAmount) === 1000000, "Nominal disetujui penuh Rp 1.000.000");

    // 2. Approve Parsial pada dPartial (1.200.000 dari 1.500.000)
    const appPartialRes = await adminApproveRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${dPartial.refund.id}/approve`, {
        method: "POST",
        token: admin1Token,
        body: { approvedAmount: 1200000, adminNotes: "Potongan biaya admin vendor" },
      }),
      { params: Promise.resolve({ id: dPartial.refund.id }) }
    );
    const appPartialBody = await appPartialRes.json();
    assert(appPartialRes.status === 200 && appPartialBody.data.status === "APPROVED", "Approve parsial berhasil -> APPROVED");
    assert(Number(appPartialBody.data.approvedAmount) === 1200000, "Nominal parsial Rp 1.200.000 tercatat benar");

    // 3. Reject tanpa alasan ditolak (400)
    const rejInvalidRes = await adminRejectRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${dReject.refund.id}/reject`, {
        method: "POST",
        token: admin1Token,
        body: { rejectionReason: "   " },
      }),
      { params: Promise.resolve({ id: dReject.refund.id }) }
    );
    assert(rejInvalidRes.status === 400, "Reject tanpa alasan ditolak (400)");

    // 4. Reject valid pada dReject
    const rejValidRes = await adminRejectRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${dReject.refund.id}/reject`, {
        method: "POST",
        token: admin1Token,
        body: { rejectionReason: "Permintaan melebihi batas ketentuan pembatalan." },
      }),
      { params: Promise.resolve({ id: dReject.refund.id }) }
    );
    const rejValidBody = await rejValidRes.json();
    assert(rejValidRes.status === 200 && rejValidBody.data.status === "REJECTED", "Reject valid berhasil -> REJECTED");

    // -------------------------------------------------------------------------
    // BAGIAN 5: Upload Bukti Valid/Invalid & Process Refund + Concurrency 409
    // -------------------------------------------------------------------------
    console.log("\n--- BAGIAN 5: Upload Bukti Cloudinary, Process & Conflict 409 ---");
    // Mock Cloudinary upload_stream agar tidak mengunggah sampah ke akun Cloudinary asli
    const testCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "demo";
    cloudinary.uploader.upload_stream = ((options: any, callback: any) => {
      return {
        end: (buf: Buffer) => {
          callback(null, {
            secure_url: `https://res.cloudinary.com/${testCloudName}/image/upload/v1796150000/${options.folder}/${options.public_id}.png`,
            public_id: `${options.folder}/${options.public_id}`,
            width: 800,
            height: 600,
            format: "png",
            bytes: buf.length,
          });
        },
      };
    }) as any;

    // Upload file invalid (teks palsu) ditolak
    const invalidForm = new FormData();
    invalidForm.append(
      "file",
      new File([Buffer.from("not-an-image-script")], "fake.jpg", { type: "image/jpeg" })
    );
    const badUploadReq = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: { authorization: `Bearer ${admin2Token}` },
      body: invalidForm,
    });
    const badUploadRes = await adminUploadProof(badUploadReq);
    assert(badUploadRes.status === 400, "Upload file palsu/invalid ditolak (400)");

    // Upload file PNG valid
    const validForm = new FormData();
    validForm.append(
      "file",
      new File([VALID_PNG_BUFFER], "bukti-transfer.png", { type: "image/png" })
    );
    const goodUploadReq = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: { authorization: `Bearer ${admin2Token}` },
      body: validForm,
    });
    const goodUploadRes = await adminUploadProof(goodUploadReq);
    const goodUploadBody = await goodUploadRes.json();
    assert(goodUploadRes.status === 201, "Upload bukti PNG valid berhasil (201)");
    const uploadedUrl: string = goodUploadBody.data.url;
    assert(
      uploadedUrl.startsWith("https://res.cloudinary.com/") &&
        uploadedUrl.includes(REFUND_PROOFS_CLOUDINARY_FOLDER),
      "URL upload berada di folder refund-proofs HTTPS"
    );

    // Process tanpa bukti ditolak (400)
    const noProofRes = await adminProcessRefund(
      makeReq(`http://localhost:3000/api/admin/refunds/${dFull.refund.id}/process`, {
        method: "POST",
        token: admin2Token,
        body: { processedAmount: 1000000, confirmTransfer: true },
      }),
      { params: Promise.resolve({ id: dFull.refund.id }) }
    );
    assert(noProofRes.status === 400, "Process tanpa bukti transfer ditolak (400)");

    // Process paralel (double submit / 2 admin bersamaan) -> 1 berhasil 200, 1 ditolak 409
    const [procA, procB] = await Promise.all([
      adminProcessRefund(
        makeReq(`http://localhost:3000/api/admin/refunds/${dFull.refund.id}/process`, {
          method: "POST",
          token: admin1Token,
          body: {
            processedAmount: 1000000,
            transferProofUrl: uploadedUrl,
            confirmTransfer: true,
          },
        }),
        { params: Promise.resolve({ id: dFull.refund.id }) }
      ),
      adminProcessRefund(
        makeReq(`http://localhost:3000/api/admin/refunds/${dFull.refund.id}/process`, {
          method: "POST",
          token: admin2Token,
          body: {
            processedAmount: 1000000,
            transferProofUrl: uploadedUrl,
            confirmTransfer: true,
          },
        }),
        { params: Promise.resolve({ id: dFull.refund.id }) }
      ),
    ]);
    const procStatuses = [procA.status, procB.status].sort();
    assert(
      procStatuses[0] === 200 && procStatuses[1] === 409,
      `Process paralel menghasilkan tepat satu 200 dan satu konflik 409 (got: ${procStatuses.join(", ")})`
    );

    // Verifikasi status akhir dan filter PROCESSED
    const finalListRes = await adminGetRefunds(
      makeReq(`http://localhost:3000/api/admin/refunds?status=PROCESSED&search=TRIP-DASH-${ts}`, {
        token: admin1Token,
      })
    );
    const finalListBody = await finalListRes.json();
    assert(
      finalListRes.status === 200 &&
        finalListBody.data.length === 1 &&
        finalListBody.data[0].id === dFull.refund.id &&
        finalListBody.data[0].transferProofUrl === uploadedUrl,
      "Status akhir PROCESSED & transferProofUrl konsisten di API list"
    );

    console.log("\n======================================================================");
    console.log(`HASIL: ${passedAssertions} / ${totalAssertions} assertions PASSED`);
    console.log("======================================================================\n");
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
    console.log("--- Membersihkan Fixture Pengujian Dashboard di PostgreSQL ---");
    if (createdBookingIds.length > 0) {
      await prisma.tripRefund.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.tripPayment.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.tripBooking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (scheduleId) await prisma.tripSchedule.deleteMany({ where: { id: scheduleId } });
    if (tierId) await prisma.tripPackageTier.deleteMany({ where: { id: tierId } });
    if (tripId) await prisma.trip.deleteMany({ where: { id: tripId } });
    const uIds = [buyerId, admin1Id, admin2Id].filter(Boolean);
    if (uIds.length > 0) await prisma.user.deleteMany({ where: { id: { in: uIds } } });
    await prisma.$disconnect();
    console.log("  ✓ Cleanup fixture dashboard berhasil.");
  }
}

runDashboardTests().catch((err) => {
  console.error("Test Suite Gagal:", err);
  process.exit(1);
});
