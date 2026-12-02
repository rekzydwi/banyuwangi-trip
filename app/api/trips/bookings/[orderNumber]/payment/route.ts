import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireBuyer, formatAuthError } from "@/lib/auth";
import {
  createMidtransCharge,
  parseChargeResponse,
  cancelMidtransTransaction,
  MidtransChargeError,
} from "@/lib/midtrans";
import {
  reconcileTripPayment,
  parseBookingDepositSnapshot,
  parseTripDepositConfig,
} from "@/lib/trip-service";
import { Prisma } from "@prisma/client";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orderNumber: string }> }
) {
  try {
    const user = await requireBuyer();
    const { orderNumber } = await params;

    const body = await request.json();
    const paymentMethod = body.paymentMethod || "qris";

    const booking = await prisma.tripBooking.findUnique({
      where: { orderNumber },
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Pemesanan tidak ditemukan" },
        { status: 404 }
      );
    }

    if (booking.buyerId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Anda tidak berhak mengakses pesanan ini" },
        { status: 403 }
      );
    }

    // ─── VALIDASI STATUS DAN KELAYAKAN PEMBAYARAN ─────────────────────────────
    if (booking.status === "CANCELLED") {
      return NextResponse.json(
        { error: "Pesanan tidak dapat dibayar karena telah dibatalkan." },
        { status: 400 }
      );
    }

    if (booking.status === "EXPIRED") {
      return NextResponse.json(
        { error: "Pesanan tidak dapat dibayar karena telah kedaluwarsa." },
        { status: 400 }
      );
    }

    if (booking.paymentStatus === "FULLY_PAID") {
      return NextResponse.json(
        { error: "Pesanan ini sudah lunas sepenuhnya." },
        { status: 400 }
      );
    }

    if (booking.approvalStatus === "PENDING") {
      return NextResponse.json(
        {
          error:
            "Pesanan ini masih menunggu persetujuan admin untuk jadwal last-minute. Pembayaran baru dapat dilakukan setelah disetujui.",
        },
        { status: 400 }
      );
    }

    if (booking.approvalStatus === "REJECTED") {
      return NextResponse.json(
        {
          error:
            "Pesanan ini telah ditolak oleh admin dan tidak dapat dibayar.",
        },
        { status: 400 }
      );
    }

    // Tentukan konteks transaksi: Pembayaran Awal (DP/Full) atau Pelunasan (Settlement)
    let chargeAmount = 0;
    let purpose: "DOWN_PAYMENT" | "SETTLEMENT" | "FULL_PAYMENT" = "FULL_PAYMENT";
    let itemLabel = "Pembayaran Penuh";

    if (booking.status === "PENDING_PAYMENT" && booking.paymentStatus === "UNPAID") {
      // Kasus 1: Pembayaran Awal Reservasi
      // Periksa apakah buyer mengajukan perubahan skema pembayaran (DP vs FULL)
      const requestedDeposit =
        typeof body.isDeposit === "boolean"
          ? body.isDeposit
          : body.paymentScheme === "DEPOSIT"
          ? true
          : body.paymentScheme === "FULL"
          ? false
          : undefined;

      // Cek apakah ada transaksi pending aktif
      const activePendingInitial = await prisma.tripPayment.findFirst({
        where: {
          bookingId: booking.id,
          status: "PENDING",
          OR: [{ expiryTime: { gt: new Date() } }, { expiryTime: null }],
        },
      });

      if (
        requestedDeposit !== undefined &&
        activePendingInitial &&
        requestedDeposit !== (activePendingInitial.purpose === "DOWN_PAYMENT")
      ) {
        return NextResponse.json(
          {
            error:
              "Terdapat transaksi pembayaran aktif yang sedang menunggu penyelesaian. Anda tidak dapat mengubah skema pembayaran saat transaksi sedang pending.",
          },
          { status: 400 }
        );
      }

      // Jika tidak ada transaksi pending dan ada pergantian skema, update booking di server
      if (
        requestedDeposit !== undefined &&
        !activePendingInitial &&
        requestedDeposit !== booking.isDeposit
      ) {
        if (requestedDeposit) {
          // Validasi batas keberangkatan > 7 hari untuk DP
          const schedule = await prisma.tripSchedule.findUnique({
            where: { id: booking.scheduleId },
          });
          const depDate = schedule
            ? new Date(schedule.departureDate)
            : new Date(booking.departureDateSnapshot);
          const minDepositCutoff = new Date(
            depDate.getTime() - 7 * 24 * 60 * 60 * 1000
          );
          if (Date.now() >= minDepositCutoff.getTime()) {
            return NextResponse.json(
              {
                error:
                  "Pembayaran uang muka (DP) hanya tersedia untuk keberangkatan lebih dari 7 hari ke depan. Silakan pilih pembayaran penuh.",
              },
              { status: 400 }
            );
          }

          // Hitung depositAmount dari snapshot atau trip
          const snapshot = parseBookingDepositSnapshot(
            booking.termsSnapshot,
            booking
          );
          let newDepositAmount = 0;
          if (snapshot.type === "PERCENTAGE") {
            newDepositAmount = Math.round(
              Number(booking.totalAmount) * (snapshot.value / 100)
            );
          } else {
            newDepositAmount = Math.min(
              Number(booking.totalAmount),
              Math.round(snapshot.value)
            );
          }

          if (newDepositAmount <= 0) {
            newDepositAmount = Math.round(Number(booking.totalAmount) * 0.5);
          }

          await prisma.tripBooking.update({
            where: { id: booking.id },
            data: {
              isDeposit: true,
              depositAmount: new Prisma.Decimal(newDepositAmount),
              settlementDueDate: minDepositCutoff,
            },
          });

          booking.isDeposit = true;
          booking.depositAmount = new Prisma.Decimal(newDepositAmount);
        } else {
          // Switch to FULL
          await prisma.tripBooking.update({
            where: { id: booking.id },
            data: {
              isDeposit: false,
              depositAmount: new Prisma.Decimal(0),
              settlementDueDate: null,
            },
          });

          booking.isDeposit = false;
          booking.depositAmount = new Prisma.Decimal(0);
        }
      }

      const dpSnapshot = parseBookingDepositSnapshot(
        booking.termsSnapshot,
        booking
      );

      if (booking.isDeposit) {
        chargeAmount = Number(booking.depositAmount);
        purpose = "DOWN_PAYMENT";
        itemLabel =
          dpSnapshot.type === "PERCENTAGE"
            ? `Uang Muka / DP (${dpSnapshot.value}%)`
            : `Uang Muka / DP (Nominal Tetap)`;
      } else {
        chargeAmount = Number(booking.totalAmount);
        purpose = "FULL_PAYMENT";
        itemLabel = "Pembayaran Penuh";
      }
    } else if (
      booking.status === "CONFIRMED" &&
      booking.paymentStatus === "PARTIALLY_PAID"
    ) {
      // Kasus 2: Pelunasan Sisa Tagihan (Settlement)
      // Periksa apakah admin telah menetapkan batas waktu pelunasan (settlementDeadline)
      if (!booking.settlementDeadline) {
        return NextResponse.json(
          {
            error:
              "Batas waktu pelunasan belum ditetapkan oleh admin. Tagihan pelunasan belum dibuka.",
          },
          { status: 400 }
        );
      }

      // Periksa apakah batas waktu pelunasan sudah terlewati
      if (new Date() > new Date(booking.settlementDeadline)) {
        return NextResponse.json(
          {
            error:
              "Batas waktu pembayaran pelunasan telah terlewati. Silakan hubungi admin untuk perpanjangan batas waktu pembayaran.",
          },
          { status: 400 }
        );
      }

      // Hitung sisa tagihan secara presisi: Total Harga - Nominal yang Sudah Dibayar
      const remainingBalance =
        Number(booking.totalAmount) - Number(booking.paidAmount);

      if (remainingBalance <= 0) {
        return NextResponse.json(
          { error: "Pesanan ini sudah lunas sepenuhnya." },
          { status: 400 }
        );
      }

      chargeAmount = remainingBalance;
      purpose = "SETTLEMENT";
      itemLabel = "Pelunasan Trip";
    } else {
      return NextResponse.json(
        {
          error: `Pesanan tidak dapat dibayar karena status saat ini: ${booking.status} (${booking.paymentStatus}).`,
        },
        { status: 400 }
      );
    }

    // ─── PENCEGAHAN TRANSAKSI GANDA & REKONSILIASI PENDING ───────────────────
    // Hanya boleh ada SATU transaksi pembayaran aktif per booking untuk purpose ini
    const now = new Date();
    let existingPendingPayment = await prisma.tripPayment.findFirst({
      where: {
        bookingId: booking.id,
        status: "PENDING",
        purpose,
        OR: [
          { expiryTime: { gt: now } },
          { expiryTime: null },
        ],
      },
      orderBy: { createdAt: "desc" },
    });

    if (existingPendingPayment) {
      // Selalu lakukan rekonsiliasi status ke Midtrans API untuk mendeteksi apakah transaksi sudah dibayar di gateway
      const recon = await reconcileTripPayment(existingPendingPayment.midtransOrderId);

      if (recon.status === "SUCCESS") {
        return NextResponse.json({
          message: "Pembayaran telah terkonfirmasi sukses",
          data: recon.payment,
        });
      }

      // Periksa apakah instruksi pembayaran masih kosong (akibat timeout atau belum selesai charging)
      const hasInstructions = Boolean(
        existingPendingPayment.vaNumber ||
        existingPendingPayment.qrUrl ||
        existingPendingPayment.billKey ||
        existingPendingPayment.paymentInstructions
      );

      if (!hasInstructions) {
        if (recon.status === "UNCERTAIN") {
          return NextResponse.json(
            {
              error:
                recon.message ||
                "Status transaksi pembayaran sebelumnya sedang dalam proses verifikasi gateway. Mohon tunggu beberapa saat sebelum mencoba kembali.",
              activePayment: {
                paymentId: existingPendingPayment.id,
                orderId: existingPendingPayment.midtransOrderId,
                paymentMethod: existingPendingPayment.paymentMethod,
              },
            },
            { status: 400 }
          );
        }

        if (recon.status === "PENDING" && recon.payment) {
          // Berhasil dipulihkan dari gateway
          existingPendingPayment = recon.payment;
        } else if (
          recon.status === "FAILED" ||
          recon.status === "EXPIRED" ||
          recon.status === "CANCELLED"
        ) {
          // Transaksi sebelumnya terbukti sudah tidak aktif di gateway, aman untuk membuat transaksi baru
          existingPendingPayment = null;
        }
      } else {
        if (recon.status === "PENDING" && recon.payment) {
          existingPendingPayment = recon.payment;
        } else if (
          recon.status === "FAILED" ||
          recon.status === "EXPIRED" ||
          recon.status === "CANCELLED"
        ) {
          existingPendingPayment = null;
        }
      }

      if (existingPendingPayment) {
        const isSameMethod = existingPendingPayment.paymentMethod === paymentMethod;

        // Jika buyer ingin mengganti metode pembayaran, transaksi lama HARUS dibatalkan terlebih dahulu ke Midtrans API
        if (!isSameMethod && body.changePaymentMethod === true) {
          try {
            const cancelRes = await cancelMidtransTransaction(existingPendingPayment.midtransOrderId, {
              expectedAmount: Number(existingPendingPayment.amount),
            });

            if (cancelRes.isAlreadyPaid) {
              return NextResponse.json(
                {
                  error:
                    "Instruksi pembayaran sebelumnya telah terkonfirmasi dibayar di gateway. Menunggu verifikasi notifikasi.",
                  activePayment: {
                    paymentId: existingPendingPayment.id,
                    orderId: existingPendingPayment.midtransOrderId,
                    paymentMethod: existingPendingPayment.paymentMethod,
                  },
                },
                { status: 400 }
              );
            }

            if (cancelRes.success) {
              await prisma.tripPayment.updateMany({
                where: { id: existingPendingPayment.id, status: { not: "SUCCESS" } },
                data: { status: "CANCELLED" },
              });
            } else {
              return NextResponse.json(
                {
                  error: `Instruksi pembayaran (${existingPendingPayment.paymentMethod?.toUpperCase()}) belum dapat dibatalkan di gateway (${cancelRes.statusMessage || cancelRes.statusCode}). Silakan selesaikan pembayaran tersebut atau tunggu hingga batas waktu kedaluwarsa.`,
                  activePayment: {
                    paymentId: existingPendingPayment.id,
                    orderId: existingPendingPayment.midtransOrderId,
                    paymentMethod: existingPendingPayment.paymentMethod,
                  },
                },
                { status: 400 }
              );
            }
          } catch (cancelErr) {
            console.warn("[Cancel Pending Error]:", cancelErr);
            return NextResponse.json(
              {
                error: `Instruksi pembayaran (${existingPendingPayment.paymentMethod?.toUpperCase()}) masih aktif di gateway dan belum dapat dibatalkan. Silakan selesaikan pembayaran tersebut atau tunggu hingga batas waktu kedaluwarsa.`,
                activePayment: {
                  paymentId: existingPendingPayment.id,
                  orderId: existingPendingPayment.midtransOrderId,
                  paymentMethod: existingPendingPayment.paymentMethod,
                },
              },
              { status: 400 }
            );
          }
        } else {
          // Gunakan kembali instruksi pembayaran yang sedang aktif
          return NextResponse.json({
            message: "Melanjutkan instruksi pembayaran yang aktif",
            data: {
              paymentId: existingPendingPayment.id,
              orderId: existingPendingPayment.midtransOrderId,
              transactionId: existingPendingPayment.midtransTransactionId || undefined,
              paymentMethod: existingPendingPayment.paymentMethod || paymentMethod,
              paymentType: existingPendingPayment.paymentChannel || paymentMethod,
              grossAmount: Number(existingPendingPayment.amount),
              vaNumber: existingPendingPayment.vaNumber,
              bank: existingPendingPayment.bank,
              billerCode: existingPendingPayment.billerCode,
              billKey: existingPendingPayment.billKey,
              qrUrl: existingPendingPayment.qrUrl,
              qrString: existingPendingPayment.qrString,
              deepLinkUrl: existingPendingPayment.deepLinkUrl,
              expiryTime: existingPendingPayment.expiryTime?.toISOString() || null,
            },
          });
        }
      }
    }

    // ─── TWO-PHASE ATOMIC LOCAL RESERVATION (CONCURRENCY-SAFE) ────────────────
    // Kunci baris booking selama 5-10ms untuk mencegah dua request bersamaan membuat dua order Midtrans
    const reservation = await prisma.$transaction(async (tx) => {
      // Row lock pada TripBooking memastikan serialisasi request per booking
      await tx.$queryRaw`SELECT id FROM "TripBooking" WHERE id = ${booking.id} FOR UPDATE`;

      // Cek ulang (double-check) di dalam lock
      const doubleCheckPending = await tx.tripPayment.findFirst({
        where: {
          bookingId: booking.id,
          status: "PENDING",
          purpose,
          OR: [
            { expiryTime: { gt: new Date() } },
            { expiryTime: null },
          ],
        },
        orderBy: { createdAt: "desc" },
      });

      if (doubleCheckPending) {
        return { isExisting: true, payment: doubleCheckPending };
      }

      // Generate unique payment order ID
      const payIndex = Date.now().toString().slice(-4);
      const prefix = purpose === "SETTLEMENT" ? "SETTLE" : "PAY";
      const midtransOrderId = `${booking.orderNumber}-${prefix}-${payIndex}`;

      // Create payment reservation in DB
      const created = await tx.tripPayment.create({
        data: {
          bookingId: booking.id,
          buyerId: user.id,
          purpose,
          midtransOrderId,
          amount: new Prisma.Decimal(chargeAmount),
          paymentMethod,
          status: "PENDING",
        },
      });

      return { isExisting: false, payment: created };
    });

    if (reservation.isExisting) {
      let activePay = reservation.payment;
      const hasInst = Boolean(
        activePay.vaNumber ||
        activePay.qrUrl ||
        activePay.billKey ||
        activePay.paymentInstructions
      );

      // Jika instruksi masih kosong, request paralel lain sedang dalam proses charging Midtrans (Phase 2).
      // Tunggu hingga 2 detik (polling per 400ms) agar instruksi terisi di database.
      if (!hasInst) {
        for (let i = 0; i < 5; i++) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          const refreshed = await prisma.tripPayment.findUnique({
            where: { id: activePay.id },
          });
          if (
            refreshed &&
            (refreshed.vaNumber ||
              refreshed.qrUrl ||
              refreshed.billKey ||
              refreshed.paymentInstructions ||
              refreshed.status !== "PENDING")
          ) {
            activePay = refreshed;
            break;
          }
        }
      }

      // Jika masih kosong setelah menunggu, coba lakukan rekonsiliasi
      if (
        !activePay.vaNumber &&
        !activePay.qrUrl &&
        !activePay.billKey &&
        !activePay.paymentInstructions &&
        activePay.status === "PENDING"
      ) {
        const recon = await reconcileTripPayment(activePay.midtransOrderId);
        if (recon.payment) {
          activePay = recon.payment;
        }
      }

      // Request paralel lain sudah membuat reservasi; gunakan kembali
      return NextResponse.json({
        message: "Melanjutkan instruksi pembayaran yang aktif",
        data: {
          paymentId: activePay.id,
          orderId: activePay.midtransOrderId,
          transactionId: activePay.midtransTransactionId || undefined,
          paymentMethod: activePay.paymentMethod || paymentMethod,
          paymentType: activePay.paymentChannel || paymentMethod,
          grossAmount: Number(activePay.amount),
          vaNumber: activePay.vaNumber,
          bank: activePay.bank,
          billerCode: activePay.billerCode,
          billKey: activePay.billKey,
          qrUrl: activePay.qrUrl,
          qrString: activePay.qrString,
          deepLinkUrl: activePay.deepLinkUrl,
          expiryTime: activePay.expiryTime?.toISOString() || null,
        },
      });
    }

    const tripPayment = reservation.payment;

    // ─── CALL GATEWAY DILUAR DATABASE TRANSACTION ─────────────────────────────
    let normalized: any = null;
    try {
      const chargeRes = await createMidtransCharge({
        orderId: tripPayment.midtransOrderId,
        amount: chargeAmount,
        paymentMethod,
        customer: {
          first_name: booking.customerName,
          email: booking.customerEmail,
          phone: booking.customerPhone,
        },
        itemDetails: [
          {
            id: booking.tripId,
            name: `${booking.tripTitleSnapshot} (${itemLabel})`.slice(0, 50),
            price: Math.round(chargeAmount),
            quantity: 1,
          },
        ],
      });

      normalized = await parseChargeResponse(chargeRes, paymentMethod);

      try {
        await prisma.tripPayment.update({
          where: { id: tripPayment.id },
          data: {
            midtransTransactionId: normalized.transactionId || null,
            vaNumber: normalized.vaNumber || null,
            bank: normalized.bank || null,
            billerCode: normalized.billerCode || null,
            billKey: normalized.billKey || null,
            qrUrl: normalized.qrUrl || null,
            qrString: normalized.qrString || null,
            deepLinkUrl: normalized.deepLinkUrl || null,
            expiryTime: normalized.expiryTime ? new Date(normalized.expiryTime) : null,
            paymentInstructions: (normalized as unknown) as Prisma.InputJsonValue,
          },
        });
      } catch (dbSaveErr) {
        // Skenario 9: Penyimpanan respons Midtrans ke database gagal
        // JANGAN tandai FAILED! Midtrans sudah berhasil membuat transaksi di gateway.
        // Data tetap PENDING di DB, dan respons in-memory tetap dikembalikan ke pelanggan.
        console.error("[POST /payment] Gagal menyimpan respons Midtrans ke database:", dbSaveErr);
      }

      return NextResponse.json({
        message: "Instruksi pembayaran berhasil dibuat",
        data: {
          paymentId: tripPayment.id,
          ...normalized,
        },
      });
    } catch (chargeErr) {
      // Analisis status error gateway
      const isUncertain =
        chargeErr instanceof MidtransChargeError
          ? chargeErr.isUncertain
          : true; // Default ke uncertain untuk fail-safe

      if (isUncertain) {
        // Skenario 2, 3, 4: Timeout atau status tidak diketahui.
        // JANGAN langsung ubah status menjadi FAILED!
        // Lakukan rekonsiliasi ke Status API:
        try {
          const recon = await reconcileTripPayment(tripPayment.midtransOrderId);

          if (recon.status === "PENDING" && recon.payment) {
            // Berhasil dipulihkan dari Status API Midtrans!
            return NextResponse.json({
              message: "Instruksi pembayaran berhasil dipulihkan dari gateway",
              data: {
                paymentId: recon.payment.id,
                orderId: recon.payment.midtransOrderId,
                transactionId: recon.payment.midtransTransactionId || undefined,
                paymentMethod: recon.payment.paymentMethod || paymentMethod,
                paymentType: recon.payment.paymentChannel || paymentMethod,
                grossAmount: Number(recon.payment.amount),
                vaNumber: recon.payment.vaNumber,
                bank: recon.payment.bank,
                billerCode: recon.payment.billerCode,
                billKey: recon.payment.billKey,
                qrUrl: recon.payment.qrUrl,
                qrString: recon.payment.qrString,
                deepLinkUrl: recon.payment.deepLinkUrl,
                expiryTime: recon.payment.expiryTime?.toISOString() || null,
              },
            });
          }

          if (recon.status === "SUCCESS") {
            return NextResponse.json({
              message: "Pembayaran telah terkonfirmasi sukses",
              data: recon.payment,
            });
          }

          if (recon.status === "FAILED" && recon.canRetry) {
            // Gateway mengonfirmasi 404 (order tidak ada di gateway setelah grace period)
            throw new Error(
              chargeErr instanceof Error ? chargeErr.message : "Gagal membuat transaksi di gateway"
            );
          }

          // Status masih UNCERTAIN atau masih dalam grace period: pertahankan status PENDING, cegah duplikasi order
          return NextResponse.json(
            {
              error:
                recon.message ||
                "Koneksi gateway pembayaran mengalami gangguan/timeout. Sistem sedang memverifikasi status transaksi. Silakan tunggu beberapa saat atau refresh halaman sebelum mencoba kembali.",
              orderId: tripPayment.midtransOrderId,
            },
            { status: 504 }
          );
        } catch (reconErr) {
          if (
            reconErr instanceof Error &&
            reconErr.message.includes("Gagal membuat transaksi di gateway")
          ) {
            throw reconErr;
          }
          return NextResponse.json(
            {
              error:
                "Koneksi ke gateway pembayaran mengalami timeout. Status transaksi sedang dalam proses verifikasi. Mohon tidak membuat transaksi baru.",
              orderId: tripPayment.midtransOrderId,
            },
            { status: 504 }
          );
        }
      } else {
        // Error pasti gagal dari gateway (misal validasi 400 Bad Request)
        await prisma.tripPayment.updateMany({
          where: { id: tripPayment.id, status: { not: "SUCCESS" } },
          data: { status: "FAILED" },
        });
        throw chargeErr;
      }
    }
  } catch (error) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error("[POST /api/trips/bookings/[orderNumber]/payment error]:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal membuat transaksi pembayaran",
      },
      { status: 400 }
    );
  }
}
