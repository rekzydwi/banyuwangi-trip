/**
 * TEST SUITE: AUDIT TAHAP 2.3.1 — QRIS PAYMENT GENERATION & SECURITY
 *
 * Menguji secara komprehensif:
 * 1. Validasi Spesifikasi EMVCo QRIS (isValidQrisString)
 * 2. Pembuatan QR Code Lokal In-Memory (generateLocalQrDataUrl)
 * 3. Eliminasi Lengkap Generator QR Pihak Ketiga (Zero External Request)
 * 4. Penanganan parseChargeResponse (Valid, Kosong, Format Tidak Valid, Official Actions, Untrusted Domains)
 * 5. Proteksi terhadap Pembuatan QRIS Palsu / Karangan (QRIS-TRIP-...)
 * 6. Keamanan Fallback Sandbox Mock (Local Base64 PNG, Tanpa URL Eksternal)
 */

process.env.DATABASE_URL = "postgresql://mock:mock@localhost:5432/mock";

import fs from "fs";
import path from "path";
import {
  isValidQrisString,
  generateLocalQrDataUrl,
  parseChargeResponse,
  createMidtransCharge,
} from "../lib/midtrans";
import type { MidtransChargeResponse } from "../lib/midtrans";

let passedCount = 0;
let totalCount = 0;

function assert(condition: boolean, desc: string) {
  totalCount++;
  if (condition) {
    passedCount++;
    console.log(`  ✓ [PASS] ${desc}`);
  } else {
    console.error(`  ✗ [FAIL] ${desc}`);
    throw new Error(`Assertion failed: ${desc}`);
  }
}

async function runTests() {
  console.log("======================================================================");
  console.log("TEST SUITE: QRIS PAYMENT GENERATION & SECURITY AUDIT");
  console.log("======================================================================\n");

  const validEmvcoQr =
    "00020101021226540014ID.LINKAJA.WWW011893600911002230683602150000000000000000303UMI51440014ID.CO.QRIS.WWW0215ID102002100000303UMI5204581253033605802ID5919TRIP BANYUWANGI6009BANYUWANGI61056841162070703A016304";

  // ---------------------------------------------------------------------------
  // 1. VALIDASI FORMAT EMVCo QRIS (isValidQrisString)
  // ---------------------------------------------------------------------------
  console.log("--- 1. Validasi Format EMVCo QRIS (isValidQrisString) ---");

  assert(
    isValidQrisString(validEmvcoQr) === true,
    "QRIS standar Bank Indonesia/EMVCo diawali 000201 dan panjang >= 30 dinyatakan VALID"
  );

  const anotherValidQr =
    "00020101021126580011ID.DANA.WWW011893600915302199225502150000000000000000303UMI51440014ID.CO.QRIS.WWW0215ID102002100000303UMI5204549953033605802ID5919TRIP BANYUWANGI6009BANYUWANGI61056841162070703A016304";
  assert(
    isValidQrisString(anotherValidQr) === true,
    "Payload QRIS DANA/ShopeePay/Gopay yang valid dikenali sebagai true"
  );

  assert(
    isValidQrisString("QRIS-TRIP-ORDER123-350000") === false,
    "String buatan/karangan lokal (QRIS-TRIP-...) ditolak sebagai invalid (false)"
  );

  assert(
    isValidQrisString("") === false,
    "String kosong ditolak sebagai invalid (false)"
  );

  assert(
    isValidQrisString("    ") === false,
    "String whitespace ditolak sebagai invalid (false)"
  );

  assert(
    isValidQrisString(null) === false,
    "null ditolak sebagai invalid (false)"
  );

  assert(
    isValidQrisString(undefined) === false,
    "undefined ditolak sebagai invalid (false)"
  );

  assert(
    isValidQrisString("000201") === false,
    "Prefix 000201 dengan panjang < 30 karakter ditolak sebagai invalid (false)"
  );

  assert(
    isValidQrisString("https://api.qrserver.com/v1/create-qr-code/?data=foo") === false,
    "URL web eksternal ditolak sebagai invalid (false)"
  );

  assert(
    isValidQrisString("01020101021226540014ID.LINKAJA.WWW011893600911002230683602150000") === false,
    "Payload panjang yang tidak diawali 000201 ditolak sebagai invalid (false)"
  );

  // ---------------------------------------------------------------------------
  // 2. PEMBUATAN QR CODE LOKAL SECARA IN-MEMORY (generateLocalQrDataUrl)
  // ---------------------------------------------------------------------------
  console.log("\n--- 2. Pembuatan QR Code Lokal In-Memory (generateLocalQrDataUrl) ---");

  // Pasang guard pada global.fetch untuk membuktikan ZERO outbound HTTP requests
  const originalFetch = global.fetch;
  let outboundFetchAttempted = false;
  (global as any).fetch = async (url: string) => {
    outboundFetchAttempted = true;
    throw new Error(`OUTBOUND CALL DETECTED TO: ${url}`);
  };

  try {
    const startTime = Date.now();
    const dataUrl = await generateLocalQrDataUrl(validEmvcoQr);
    const duration = Date.now() - startTime;

    assert(
      typeof dataUrl === "string" && dataUrl.startsWith("data:image/png;base64,"),
      "Hasil generate adalah Data URL PNG Base64 lokal valid"
    );

    assert(
      outboundFetchAttempted === false,
      "Zero network request: proses generate 100% lokal in-memory tanpa HTTP outbound"
    );

    assert(
      duration < 300,
      `Waktu generate sangat cepat (${duration}ms < 300ms)`
    );

    // Validasi struktur biner PNG dari base64
    const base64Data = dataUrl.replace("data:image/png;base64,", "");
    const buffer = Buffer.from(base64Data, "base64");
    // PNG Header Signature: 89 50 4E 47 0D 0A 1A 0A
    const isPngHeader =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    assert(
      isPngHeader === true,
      "Header data URL terverifikasi sebagai format gambar PNG valid"
    );

    // Verifikasi penanganan payload invalid
    let threwForInvalid = false;
    try {
      await generateLocalQrDataUrl("QRIS-TRIP-ORDER-FAKE");
    } catch {
      threwForInvalid = true;
    }
    assert(
      threwForInvalid === true,
      "generateLocalQrDataUrl melempar error saat menerima string QRIS tidak valid"
    );
  } finally {
    global.fetch = originalFetch;
  }

  // ---------------------------------------------------------------------------
  // 3. NORMALISASI RESPONS CHARGE (parseChargeResponse)
  // ---------------------------------------------------------------------------
  console.log("\n--- 3. Normalisasi Respons Charge (parseChargeResponse) ---");

  // Kasus A: Midtrans mengembalikan qr_string EMVCo valid
  const chargeWithValidQr: MidtransChargeResponse = {
    status_code: "201",
    status_message: "QRIS charge created",
    transaction_id: "tx-qris-001",
    order_id: "TRIP-20261125-ABCD-PAY-1",
    gross_amount: "350000.00",
    payment_type: "qris",
    transaction_status: "pending",
    qr_string: validEmvcoQr,
  };
  const normalizedA = await parseChargeResponse(chargeWithValidQr, "qris");
  assert(
    typeof normalizedA.qrUrl === "string" && normalizedA.qrUrl.startsWith("data:image/png;base64,"),
    "Kasus A: qr_string valid dikonversi menjadi data:image/png;base64 URL lokal"
  );
  assert(
    normalizedA.qrString === validEmvcoQr,
    "Kasus A: qrString asli EMVCo disimpan persis apa adanya"
  );
  assert(
    !normalizedA.qrUrl?.includes("api.qrserver.com"),
    "Kasus A: qrUrl TIDAK menggunakan api.qrserver.com"
  );

  // Kasus B: Midtrans mengembalikan respons tanpa qr_string (null / undefined)
  const chargeWithoutQr: MidtransChargeResponse = {
    status_code: "201",
    status_message: "Charge created without qr_string yet",
    transaction_id: "tx-qris-002",
    order_id: "TRIP-20261125-ABCD-PAY-2",
    gross_amount: "350000.00",
    payment_type: "qris",
    transaction_status: "pending",
    qr_string: undefined,
  };
  const normalizedB = await parseChargeResponse(chargeWithoutQr, "qris");
  assert(
    normalizedB.qrUrl === null,
    "Kasus B: qr_string kosong menghasilkan qrUrl = null (TIDAK membuat QR palsu)"
  );
  assert(
    normalizedB.qrString === null,
    "Kasus B: qrString diset ke null"
  );

  // Kasus C: qr_string berisi string karangan / tidak valid
  const chargeWithFakeQr: MidtransChargeResponse = {
    status_code: "201",
    status_message: "Charge with fake qr",
    transaction_id: "tx-qris-003",
    order_id: "TRIP-20261125-ABCD-PAY-3",
    gross_amount: "350000.00",
    payment_type: "qris",
    transaction_status: "pending",
    qr_string: "QRIS-TRIP-ORDER123-350000",
  };
  const normalizedC = await parseChargeResponse(chargeWithFakeQr, "qris");
  assert(
    normalizedC.qrUrl === null,
    "Kasus C: String karangan ditolak dan menghasilkan qrUrl = null"
  );
  assert(
    normalizedC.qrString === null,
    "Kasus C: qrString diset ke null untuk mencegah penyimpanan payload rusak"
  );

  // Kasus D: Midtrans menyertakan actions URL resmi dari domain Midtrans
  const chargeWithOfficialAction: MidtransChargeResponse = {
    status_code: "201",
    status_message: "Charge with official action",
    transaction_id: "tx-qris-004",
    order_id: "TRIP-20261125-ABCD-PAY-4",
    gross_amount: "350000.00",
    payment_type: "qris",
    transaction_status: "pending",
    actions: [
      {
        name: "generate-qr-code",
        method: "GET",
        url: "https://api.sandbox.midtrans.com/v2/qris/3e0599d3/qr-code",
      },
    ],
  };
  const normalizedD = await parseChargeResponse(chargeWithOfficialAction, "qris");
  assert(
    normalizedD.qrUrl === "https://api.sandbox.midtrans.com/v2/qris/3e0599d3/qr-code",
    "Kasus D: URL aksi dari domain resmi Midtrans (api.sandbox.midtrans.com) diterima dengan aman"
  );

  // Kasus E: Actions URL mengarah ke domain pihak ketiga yang tidak tepercaya
  const chargeWithUntrustedAction: MidtransChargeResponse = {
    status_code: "201",
    status_message: "Charge with untrusted action",
    transaction_id: "tx-qris-005",
    order_id: "TRIP-20261125-ABCD-PAY-5",
    gross_amount: "350000.00",
    payment_type: "qris",
    transaction_status: "pending",
    actions: [
      {
        name: "generate-qr-code",
        method: "GET",
        url: "https://api.qrserver.com/v1/create-qr-code/?data=foo",
      },
    ],
  };
  const normalizedE = await parseChargeResponse(chargeWithUntrustedAction, "qris");
  assert(
    normalizedE.qrUrl === null,
    "Kasus E: Actions URL dari domain eksternal tidak tepercaya (api.qrserver.com) DITOLAK (qrUrl = null)"
  );

  // ---------------------------------------------------------------------------
  // 4. VERIFIKASI SANDBOX MOCK CHARGE (createMidtransCharge fallback)
  // ---------------------------------------------------------------------------
  console.log("\n--- 4. Verifikasi Sandbox Mock Charge (Fallback Mode) ---");

  // Atur environment agar memicu fallback sandbox mode
  process.env.MIDTRANS_IS_PRODUCTION = "false";
  process.env.MIDTRANS_SERVER_KEY = "SB-Mid-server-dummy-key";
  process.env.MIDTRANS_DISABLE_FALLBACK = "false";

  // Simulasikan charge QRIS di mode fallback
  const mockCharge = await createMidtransCharge({
    orderId: "TRIP-MOCK-TEST-1",
    amount: 350000,
    paymentMethod: "qris",
    customer: {
      first_name: "Tester",
      email: "tester@example.com",
    },
  });

  assert(
    mockCharge.payment_type === "qris",
    "Fallback sandbox mengembalikan payment_type: qris"
  );
  assert(
    isValidQrisString(mockCharge.qr_string),
    "Fallback sandbox menyertakan mock qr_string EMVCo yang valid"
  );
  assert(
    Array.isArray(mockCharge.actions) && mockCharge.actions.length > 0,
    "Fallback sandbox memiliki array actions"
  );
  const actionUrl = mockCharge.actions?.[0]?.url || "";
  assert(
    actionUrl.startsWith("data:image/png;base64,"),
    "Fallback sandbox menghasilkan action URL berupa Data URL lokal (bukan eksternal)"
  );
  assert(
    !actionUrl.includes("api.qrserver.com"),
    "Fallback sandbox TIDAK memanggil atau mereferensikan api.qrserver.com"
  );

  // ---------------------------------------------------------------------------
  // 5. STATIC AUDIT KODE: ELIMINASI PENUH API.QRSERVER.COM
  // ---------------------------------------------------------------------------
  console.log("\n--- 5. Static Audit Kode: Zero Third-Party QR Leak ---");

  const repoRoot = path.resolve(__dirname, "..");
  const filesToCheck = [
    path.join(repoRoot, "lib", "midtrans.ts"),
    path.join(repoRoot, "lib", "trip-service.ts"),
    path.join(repoRoot, "app", "account", "bookings", "page.tsx"),
    path.join(repoRoot, "app", "api", "trips", "bookings", "route.ts"),
    path.join(repoRoot, "app", "api", "trips", "bookings", "[orderNumber]", "payment", "route.ts"),
  ];

  for (const filePath of filesToCheck) {
    const content = fs.readFileSync(filePath, "utf-8");
    const lines = content.split("\n");
    let fileHasLeak = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Abaikan baris komentar yang menjelaskan pelarangan
      if (line.trim().startsWith("//") || line.trim().startsWith("*")) {
        continue;
      }
      if (line.includes("api.qrserver.com")) {
        fileHasLeak = true;
        console.error(`Leak found at ${filePath}:${i + 1}: ${line}`);
      }
    }
    assert(
      !fileHasLeak,
      `Tidak ada referensi executable api.qrserver.com di ${path.basename(filePath)}`
    );
  }

  // Verifikasi tidak ada lagi string palsu "QRIS-TRIP-" yang dibuat
  const midtransContent = fs.readFileSync(path.join(repoRoot, "lib", "midtrans.ts"), "utf-8");
  assert(
    !midtransContent.includes("QRIS-TRIP-"),
    "lib/midtrans.ts tidak lagi mengandung template QRIS palsu ('QRIS-TRIP-')"
  );

  console.log("\n======================================================================");
  console.log(`🎉 SEMUA SKENARIO PENGUJIAN QRIS BERHASIL! (${passedCount} / ${totalCount} Assertions)`);
  console.log("======================================================================\n");
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
