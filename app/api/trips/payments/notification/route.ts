import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyMidtransSignature } from "@/lib/midtrans";
import { confirmTripPayment } from "@/lib/trip-service";
import { Prisma } from "@prisma/client";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const orderId = body.order_id as string | undefined;
    const statusCode = body.status_code as string | undefined;
    const grossAmount = body.gross_amount as string | undefined;
    const signatureKey = body.signature_key as string | undefined;
    const transactionStatus = body.transaction_status as string | undefined;
    const fraudStatus = body.fraud_status as string | undefined;
    const transactionId = body.transaction_id as string | undefined;
    const paymentType = body.payment_type as string | undefined;

    if (!orderId || !statusCode || !grossAmount || !signatureKey) {
      return NextResponse.json(
        { error: "Payload webhook Midtrans tidak lengkap" },
        { status: 400 }
      );
    }

    // Verify signature strictly across all environments (no bypass)
    const isValidSignature = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: signatureKey,
    });

    if (!isValidSignature) {
      console.warn(`[Midtrans Webhook] Signature tidak valid untuk order: ${orderId}`);
      return NextResponse.json(
        { error: "Signature webhook tidak valid" },
        { status: 403 }
      );
    }

    const numericAmount = parseFloat(grossAmount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return NextResponse.json(
        { error: "Nilai gross_amount tidak valid" },
        { status: 400 }
      );
    }

    // Process transaction status
    if (
      transactionStatus === "settlement" ||
      (transactionStatus === "capture" && fraudStatus === "accept")
    ) {
      // Payment Successful
      const result = await confirmTripPayment({
        midtransOrderId: orderId,
        midtransTransactionId: transactionId,
        grossAmount: numericAmount,
        paymentMethod: paymentType,
        rawWebhook: body as Prisma.InputJsonValue,
      });

      console.log(
        `[Midtrans Webhook] Pembayaran sukses untuk order ${orderId} (alreadyProcessed: ${result.alreadyProcessed})`
      );
    } else if (transactionStatus === "capture" && fraudStatus === "challenge") {
      // Challenged by fraud system (jangan menimpa jika status sudah SUCCESS)
      await prisma.tripPayment.updateMany({
        where: {
          midtransOrderId: orderId,
          status: { not: "SUCCESS" },
        },
        data: {
          status: "PENDING",
          fraudStatus: "challenge",
          midtransTransactionId: transactionId,
          rawWebhook: body as Prisma.InputJsonValue,
        },
      });
      console.log(`[Midtrans Webhook] Pembayaran challenge untuk order ${orderId}`);
    } else if (
      transactionStatus === "cancel" ||
      transactionStatus === "deny" ||
      transactionStatus === "expire"
    ) {
      // Payment Failed or Expired (jangan pernah menimpa jika status sudah SUCCESS)
      const newStatus = transactionStatus === "expire" ? "EXPIRED" : "FAILED";

      const updateResult = await prisma.tripPayment.updateMany({
        where: {
          midtransOrderId: orderId,
          status: { not: "SUCCESS" },
        },
        data: {
          status: newStatus,
          midtransTransactionId: transactionId,
          rawWebhook: body as Prisma.InputJsonValue,
        },
      });

      console.log(
        `[Midtrans Webhook] Pembayaran ${newStatus} untuk order ${orderId} (updated: ${updateResult.count})`
      );
    } else if (transactionStatus === "pending") {
      // Waiting for buyer action (jangan menimpa jika status sudah SUCCESS)
      await prisma.tripPayment.updateMany({
        where: {
          midtransOrderId: orderId,
          status: { not: "SUCCESS" },
        },
        data: {
          midtransTransactionId: transactionId,
          rawWebhook: body as Prisma.InputJsonValue,
        },
      });
    }

    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[Midtrans Webhook Error]:", error);
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan saat memproses notifikasi pembayaran";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
