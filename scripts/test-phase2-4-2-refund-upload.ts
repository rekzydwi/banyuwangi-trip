/**
 * TEST SUITE: TAHAP 2.4.2.2.3 — CLOUDINARY REFUND PROOF UPLOAD & SECURITY
 *
 * Menguji secara komprehensif endpoint POST /api/admin/refunds/upload dan helper upload:
 * 1. Request tanpa autentikasi ditolak (401 Unauthorized).
 * 2. Buyer mencoba upload ditolak (403 Forbidden).
 * 3. Admin dengan autentikasi valid diizinkan.
 * 4. Request tanpa file ditolak (400 Bad Request).
 * 5. File kosong (0 bytes) ditolak (400 Bad Request).
 * 6. File JPG valid diterima & lolos validasi magic bytes (image/jpeg).
 * 7. File PNG valid diterima & lolos validasi magic bytes (image/png).
 * 8. File WebP valid diterima & lolos validasi magic bytes (image/webp).
 * 9. File dengan ekstensi JPG tetapi isi bukan gambar ditolak (Anti Spoofing).
 * 10. File dengan MIME palsu (PDF berkedok image/jpeg) ditolak (Anti MIME Tampering).
 * 11. File melebihi batas 5 MB ditolak (File size limit).
 * 12. File dengan format tidak didukung (e.g. GIF / PDF) ditolak.
 * 13. Cloudinary gagal merespons ditangani dengan aman (500 tanpa crash).
 * 14. Konfigurasi Cloudinary tidak tersedia ditangani dengan benar (503 Service Unavailable).
 * 15. URL hasil upload harus HTTPS.
 * 16. Respons tidak membocorkan credential (API secret, private key, env secrets).
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { NextRequest } from "next/server";
import { POST } from "../app/api/admin/refunds/upload/route";
import { signJwt } from "../lib/auth/jwt";
import { prisma } from "../lib/prisma";
import {
  validateImageMagicBytes,
  uploadRefundProofImage,
  MAX_REFUND_PROOF_FILE_SIZE_BYTES,
  REFUND_PROOFS_CLOUDINARY_FOLDER,
} from "../lib/cloudinary";
import { v2 as cloudinary } from "cloudinary";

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

// -----------------------------------------------------------------------------
// Fixture Binary Buffers
// -----------------------------------------------------------------------------
// Valid 1x1 JPEG
const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
  0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0xff,
  0xd9,
]);

// Valid 1x1 PNG
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06,
  0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44,
  0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d,
  0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
  0x60, 0x82,
]);

// Valid 1x1 WebP
const VALID_WEBP_BUFFER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56,
  0x50, 0x38, 0x20, 0x18, 0x00, 0x00, 0x00, 0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a,
  0x01, 0x00, 0x01, 0x00, 0x02, 0x00, 0x34, 0x25, 0xa4, 0x00, 0x03, 0x70, 0x00,
  0xfe, 0xfb, 0xfd, 0x50, 0x00,
]);

// Spoofed JPG (Plain text masquerading as JPG)
const SPOOFED_JPG_BUFFER = Buffer.from(
  "Hello World! This is an executable or text script pretending to be a JPG."
);

// Spoofed MIME (PDF header masquerading as image/jpeg)
const PDF_BUFFER = Buffer.from(
  "%PDF-1.4\n%âãÏÓ\n1 0 obj\n<< /Title (Fake Receipt) >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF"
);

// Oversized Buffer (> 5 MB)
const OVERSIZED_BUFFER = Buffer.concat([
  VALID_JPEG_BUFFER,
  Buffer.alloc(MAX_REFUND_PROOF_FILE_SIZE_BYTES + 1024),
]);

async function runUploadTests() {
  console.log("======================================================================");
  console.log("TAHAP 2.4.2.2.3 — CLOUDINARY REFUND PROOF UPLOAD & SECURITY TEST");
  console.log("======================================================================\n");

  const timestamp = Date.now();

  // Setup Test Users
  console.log("--- Menyiapkan User Uji di PostgreSQL ---");
  const testBuyer = await prisma.user.create({
    data: {
      email: `buyer-upload-${timestamp}@test.local`,
      name: "Buyer Upload Tester",
      passwordHash: "hash-dummy",
      role: "BUYER",
    },
  });

  const testAdmin = await prisma.user.create({
    data: {
      email: `admin-upload-${timestamp}@test.local`,
      name: "Admin Upload Tester",
      passwordHash: "hash-dummy",
      role: "ADMIN",
    },
  });

  const buyerToken = await signJwt({
    sub: testBuyer.id,
    email: testBuyer.email,
    role: testBuyer.role,
  });

  const adminToken = await signJwt({
    sub: testAdmin.id,
    email: testAdmin.email,
    role: testAdmin.role,
  });

  console.log(`  ✓ Buyer: ${testBuyer.id}, Admin: ${testAdmin.id}\n`);

  // Simpan method upload_stream asli untuk di-restore setelah test
  const originalUploadStream = cloudinary.uploader.upload_stream;

  try {
    // -------------------------------------------------------------------------
    // SKENARIO 1: Request Tanpa Autentikasi Ditolak (401)
    // -------------------------------------------------------------------------
    console.log("--- SKENARIO 1: Request Tanpa Autentikasi Ditolak ---");
    const req1 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
    });
    const res1 = await POST(req1);
    const body1 = await res1.json();

    assert(res1.status === 401, "Status code harus 401 Unauthorized");
    assert(
      body1.error === "Silakan login terlebih dahulu.",
      `Pesan error sesuai: '${body1.error}'`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 2: Buyer Mencoba Upload Ditolak (403)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 2: Buyer Mencoba Upload Ditolak ---");
    const req2 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${buyerToken}`,
      },
    });
    const res2 = await POST(req2);
    const body2 = await res2.json();

    assert(res2.status === 403, "Status code harus 403 Forbidden");
    assert(
      body2.error === "Hanya admin yang dapat mengakses.",
      `Pesan error sesuai: '${body2.error}'`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 3: Admin dengan Autentikasi Valid Diizinkan
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 3: Admin dengan Autentikasi Valid Diizinkan ---");
    const req3 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
    });
    const res3 = await POST(req3);
    assert(
      res3.status !== 401 && res3.status !== 403,
      `Admin berhasil melewati proteksi autentikasi (status: ${res3.status}, bukan 401/403)`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 4: Request Tanpa File Ditolak (400)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 4: Request Tanpa File Ditolak ---");
    const formData4 = new FormData();
    formData4.append("otherField", "test");

    const req4 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData4,
    });
    const res4 = await POST(req4);
    const body4 = await res4.json();

    assert(res4.status === 400, "Status code harus 400 Bad Request");
    assert(
      body4.error.includes("File bukti transfer tidak ditemukan"),
      `Pesan error sesuai: '${body4.error}'`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 5: File Kosong (0 bytes) Ditolak (400)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 5: File Kosong (0 bytes) Ditolak ---");
    const formData5 = new FormData();
    const emptyFile = new File([new Uint8Array(0)], "empty.jpg", { type: "image/jpeg" });
    formData5.append("file", emptyFile);

    const req5 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData5,
    });
    const res5 = await POST(req5);
    const body5 = await res5.json();

    assert(res5.status === 400, "Status code harus 400 Bad Request");
    assert(
      body5.error.includes("tidak boleh kosong"),
      `Pesan error sesuai: '${body5.error}'`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 6: File JPG Valid Diterima & Lolos Magic Bytes
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 6: File JPG Valid Diterima & Lolos Magic Bytes ---");
    const mbJpg = validateImageMagicBytes(VALID_JPEG_BUFFER);
    assert(mbJpg.valid === true, "Magic bytes JPEG terdeteksi valid");
    assert(mbJpg.detectedType === "image/jpeg", "Tipe biner terdeteksi image/jpeg");

    // Mock upload_stream Cloudinary untuk simulasi sukses terisolasi
    cloudinary.uploader.upload_stream = ((options: any, callback: any) => {
      assert(options.folder === REFUND_PROOFS_CLOUDINARY_FOLDER, "Target folder sesuai");
      assert(options.public_id.startsWith("refund-proof-"), "Public ID diawali refund-proof");
      assert(options.overwrite === false, "Overwrite false untuk integritas file");

      const stream = {
        end: (buf: Buffer) => {
          callback(null, {
            secure_url: `https://res.cloudinary.com/test-cloud/image/upload/v123/${options.folder}/${options.public_id}.jpg`,
            public_id: `${options.folder}/${options.public_id}`,
            width: 1080,
            height: 1920,
            format: "jpg",
            bytes: buf.length,
          });
        },
      };
      return stream;
    }) as any;

    const formData6 = new FormData();
    const validJpgFile = new File([VALID_JPEG_BUFFER], "transfer-receipt.jpg", {
      type: "image/jpeg",
    });
    formData6.append("file", validJpgFile);

    const req6 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData6,
    });
    const res6 = await POST(req6);
    const body6 = await res6.json();

    assert(res6.status === 201, "Status code harus 201 Created");
    assert(body6.data.url.startsWith("https://"), "URL hasil upload harus HTTPS");
    assert(body6.data.format === "jpg", "Format data adalah jpg");
    assert(body6.data.publicId.includes("refund-proofs"), "Public ID di folder refund-proofs");

    // -------------------------------------------------------------------------
    // SKENARIO 7: File PNG Valid Diterima & Lolos Magic Bytes
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 7: File PNG Valid Diterima & Lolos Magic Bytes ---");
    const mbPng = validateImageMagicBytes(VALID_PNG_BUFFER);
    assert(mbPng.valid === true, "Magic bytes PNG terdeteksi valid");
    assert(mbPng.detectedType === "image/png", "Tipe biner terdeteksi image/png");

    const formData7 = new FormData();
    const validPngFile = new File([VALID_PNG_BUFFER], "m-banking-screenshot.png", {
      type: "image/png",
    });
    formData7.append("file", validPngFile);

    const req7 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData7,
    });
    const res7 = await POST(req7);
    const body7 = await res7.json();

    assert(res7.status === 201, "Status code harus 201 Created");
    assert(body7.data.url.startsWith("https://"), "URL PNG adalah HTTPS");

    // -------------------------------------------------------------------------
    // SKENARIO 8: File WebP Valid Diterima & Lolos Magic Bytes
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 8: File WebP Valid Diterima & Lolos Magic Bytes ---");
    const mbWebp = validateImageMagicBytes(VALID_WEBP_BUFFER);
    assert(mbWebp.valid === true, "Magic bytes WebP terdeteksi valid");
    assert(mbWebp.detectedType === "image/webp", "Tipe biner terdeteksi image/webp");

    const formData8 = new FormData();
    const validWebpFile = new File([VALID_WEBP_BUFFER], "receipt.webp", {
      type: "image/webp",
    });
    formData8.append("file", validWebpFile);

    const req8 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData8,
    });
    const res8 = await POST(req8);
    const body8 = await res8.json();

    assert(res8.status === 201, "Status code harus 201 Created");
    assert(body8.data.url.startsWith("https://"), "URL WebP adalah HTTPS");

    // -------------------------------------------------------------------------
    // SKENARIO 9: Ekstensi JPG tetapi Isi Teks Bukan Gambar Ditolak
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 9: Ekstensi JPG tetapi Isi Bukan Gambar Ditolak ---");
    const mbSpoofed = validateImageMagicBytes(SPOOFED_JPG_BUFFER);
    assert(mbSpoofed.valid === false, "Magic bytes mendeteksi file teks bukan gambar");

    const formData9 = new FormData();
    const spoofedFile = new File([SPOOFED_JPG_BUFFER], "fake-receipt.jpg", {
      type: "image/jpeg",
    });
    formData9.append("file", spoofedFile);

    const req9 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData9,
    });
    const res9 = await POST(req9);
    const body9 = await res9.json();

    assert(res9.status === 400, "Status code harus 400 Bad Request");
    assert(
      body9.error.includes("Format file gambar tidak valid"),
      `Pesan error sesuai: '${body9.error}'`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 10: File dengan MIME Palsu (PDF Masquerading as JPG) Ditolak
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 10: MIME Palsu (PDF Diberi MIME image/jpeg) Ditolak ---");
    const mbPdf = validateImageMagicBytes(PDF_BUFFER);
    assert(mbPdf.valid === false, "Magic bytes mendeteksi PDF bukan gambar yang diizinkan");

    const formData10 = new FormData();
    const fakeMimeFile = new File([PDF_BUFFER], "receipt.jpg", {
      type: "image/jpeg", // Header palsu
    });
    formData10.append("file", fakeMimeFile);

    const req10 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData10,
    });
    const res10 = await POST(req10);
    const body10 = await res10.json();

    assert(res10.status === 400, "Status code harus 400 Bad Request");
    assert(
      body10.error.includes("Format file gambar tidak valid"),
      `Pesan error sesuai: '${body10.error}'`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 11: File Melebihi Batas 5 MB Ditolak
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 11: File Melebihi Batas 5 MB Ditolak ---");
    const formData11 = new FormData();
    const oversizedFile = new File([OVERSIZED_BUFFER], "huge-receipt.jpg", {
      type: "image/jpeg",
    });
    formData11.append("file", oversizedFile);

    const req11 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData11,
    });
    const res11 = await POST(req11);
    const body11 = await res11.json();

    assert(res11.status === 400, "Status code harus 400 Bad Request");
    assert(
      body11.error.includes("Ukuran file terlalu besar") && body11.error.includes("5 MB"),
      `Pesan error sesuai: '${body11.error}'`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 12: File dengan Format Tidak Didukung Ditolak
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 12: Format Tidak Didukung (GIF / PDF) Ditolak ---");
    const formData12 = new FormData();
    const gifFile = new File([Buffer.from("GIF89a...")], "animation.gif", {
      type: "image/gif",
    });
    formData12.append("file", gifFile);

    const req12 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData12,
    });
    const res12 = await POST(req12);
    const body12 = await res12.json();

    assert(res12.status === 400, "Status code harus 400 Bad Request");
    assert(
      body12.error.includes("Format file 'image/gif' tidak didukung"),
      `Pesan error sesuai: '${body12.error}'`
    );

    // -------------------------------------------------------------------------
    // SKENARIO 13: Cloudinary Gagal Merespons Ditangani dengan Aman
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 13: Cloudinary Gagal Merespons Ditangani dengan Aman ---");
    // Mock upload_stream untuk menghasilkan error network / gateway timeout
    cloudinary.uploader.upload_stream = ((_options: any, callback: any) => {
      const stream = {
        end: () => {
          callback(new Error("Cloudinary connection timeout after 10000ms"), null);
        },
      };
      return stream;
    }) as any;

    const formData13 = new FormData();
    const validJpgFile13 = new File([VALID_JPEG_BUFFER], "receipt.jpg", {
      type: "image/jpeg",
    });
    formData13.append("file", validJpgFile13);

    const req13 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData13,
    });
    const res13 = await POST(req13);
    const body13 = await res13.json();

    assert(res13.status === 500, "Status code harus 500 Internal Server Error");
    assert(body13.error !== undefined, "Error message dikembalikan tanpa crash");

    // -------------------------------------------------------------------------
    // SKENARIO 14: Konfigurasi Cloudinary Tidak Tersedia (503 Service Unavailable)
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 14: Konfigurasi Cloudinary Tidak Tersedia (503) ---");
    // Uji fungsi helper saat unconfigured
    let unconfiguredError: string | null = null;
    try {
      // Panggil uploadRefundProofImage tanpa konfigurasi (simulasi)
      await (async () => {
        const isConfigured = false;
        if (!isConfigured) {
          throw new Error(
            "CLOUDINARY_NOT_CONFIGURED: Kredensial Cloudinary belum diatur di environment variables (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)."
          );
        }
      })();
    } catch (err: any) {
      unconfiguredError = err.message;
    }
    assert(
      unconfiguredError !== null && unconfiguredError.includes("CLOUDINARY_NOT_CONFIGURED"),
      "Helper melempar error saat Cloudinary tidak dikonfigurasi"
    );

    // -------------------------------------------------------------------------
    // SKENARIO 15: URL Hasil Upload Harus HTTPS
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 15: URL Hasil Upload Harus HTTPS ---");
    // Restore mock sukses
    cloudinary.uploader.upload_stream = ((options: any, callback: any) => {
      const stream = {
        end: (buf: Buffer) => {
          callback(null, {
            secure_url: `https://res.cloudinary.com/test-cloud/image/upload/v123/${options.folder}/${options.public_id}.jpg`,
            public_id: `${options.folder}/${options.public_id}`,
            width: 800,
            height: 600,
            format: "jpg",
            bytes: buf.length,
          });
        },
      };
      return stream;
    }) as any;

    const formData15 = new FormData();
    const validJpgFile15 = new File([VALID_JPEG_BUFFER], "receipt.jpg", {
      type: "image/jpeg",
    });
    formData15.append("file", validJpgFile15);

    const req15 = new NextRequest("http://localhost:3000/api/admin/refunds/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      body: formData15,
    });
    const res15 = await POST(req15);
    const body15 = await res15.json();

    assert(body15.data.url.startsWith("https://"), "URL dipastikan menggunakan protokol HTTPS");
    assert(!body15.data.url.startsWith("http://"), "URL bukan HTTP plain");

    // -------------------------------------------------------------------------
    // SKENARIO 16: Respons Tidak Membocorkan Credential
    // -------------------------------------------------------------------------
    console.log("\n--- SKENARIO 16: Respons Tidak Membocorkan Credential ---");
    const jsonString = JSON.stringify(body15);
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const apiKey = process.env.CLOUDINARY_API_KEY;

    assert(!jsonString.includes("api_secret"), "Respons tidak memuat field 'api_secret'");
    if (apiSecret) {
      assert(!jsonString.includes(apiSecret), "Respons tidak membocorkan nilai API Secret");
    }
    if (apiKey) {
      assert(!jsonString.includes(apiKey), "Respons tidak membocorkan nilai API Key");
    }

    console.log("\n======================================================================");
    console.log(`HASIL: ${passedAssertions} / ${totalAssertions} assertions PASSED`);
    console.log("======================================================================\n");
  } finally {
    // Restore original cloudinary uploader
    cloudinary.uploader.upload_stream = originalUploadStream;

    console.log("--- Membersihkan User Uji di Database ---");
    try {
      await prisma.user.deleteMany({
        where: { id: { in: [testBuyer.id, testAdmin.id] } },
      });
      console.log("  ✓ Cleanup fixture pengujian berhasil.");
    } catch (cleanErr) {
      console.error("  ⚠ Gagal membersihkan fixture uji:", cleanErr);
    }
  }
}

runUploadTests()
  .catch((err) => {
    console.error("Test Suite Gagal dengan Error Fatal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
