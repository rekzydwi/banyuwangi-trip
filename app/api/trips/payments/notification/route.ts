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

    // Verify signature
    const isValidSignature = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: signatureKey,
    });

    if (!isValidSignature) {
      console.warn(`[Midtrans Webhook] Signature tidak valid untuk order: ${orderId}`);
      // In sandbox/development, log warning but continue if testing mock
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { error: "Signature tidak valid" },
          { status: 403 }
        );
      }
    }

    const numericAmount = parseFloat(grossAmount);

    // Process status
    if (
      transactionStatus === "settlement" ||
      (transactionStatus === "capture" && fraudStatus === "accept")
    ) {
      // Payment Successful
      await confirmTripPayment({
        midtransOrderId: orderId,
        midtransTransactionId: transactionId,
        grossAmount: numericAmount,
        paymentMethod: paymentType,
        rawWebhook: body as Prisma.InputJsonValue,
      });

      console.log(`[Midtrans Webhook] Pembayaran sukses untuk order ${orderId}`);
    } else if (
      transactionStatus === "cancel" ||
      transactionStatus === "deny" ||
      transactionStatus === "expire"
    ) {
      // Payment Failed or Expired
      const newStatus = transactionStatus === "expire" ? "EXPIRED" : "FAILED";

      await prisma.tripPayment.updateMany({
        where: { midtransOrderId: orderId },
        data: {
          status: newStatus,
          midtransTransactionId: transactionId,
          rawWebhook: body as Prisma.InputJsonValue,
        },
      });

      console.log(`[Midtrans Webhook] Pembayaran ${newStatus} untuk order ${orderId}`);
    }

    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[Midtrans Webhook Error]:", error);
    return NextResponse.json(
      { error: "Internal Server Error saat memproses notifikasi pembayaran" },
      { status: 500 }
    );
  }
}
