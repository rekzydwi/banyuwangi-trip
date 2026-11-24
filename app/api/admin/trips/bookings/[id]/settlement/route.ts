import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;

    const body = await request.json().catch(() => ({}));
    const action = body.action || (body.deadline ? "ACTIVATE" : undefined);
    const { deadline } = body;

    if (action !== "ACTIVATE" && action !== "DEACTIVATE") {
      return NextResponse.json(
        { error: "Aksi tidak valid. Gunakan 'ACTIVATE' atau 'DEACTIVATE'." },
        { status: 400 }
      );
    }

    const booking = await prisma.tripBooking.findFirst({
      where: {
        OR: [{ id }, { orderNumber: id }],
      },
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Pesanan tidak ditemukan." },
        { status: 404 }
      );
    }

    // ─── AKSI DEAKTIVASI ──────────────────────────────────────────────────────────
    if (action === "DEACTIVATE") {
      // Periksa apakah sedang ada transaksi pelunasan PENDING yang masih aktif
      // (termasuk jika expiryTime di masa depan atau bernilai null)
      const now = new Date();
      const activePendingSettlement = await prisma.tripPayment.findFirst({
        where: {
          bookingId: booking.id,
          purpose: "SETTLEMENT",
          status: "PENDING",
          OR: [
            { expiryTime: { gt: now } },
            { expiryTime: null },
          ],
        },
      });

      if (activePendingSettlement) {
        return NextResponse.json(
          {
            error:
              "Tidak dapat menonaktifkan pelunasan karena terdapat transaksi pembayaran pelunasan yang sedang aktif (pending). Silakan tunggu hingga transaksi kedaluwarsa.",
          },
          { status: 400 }
        );
      }

      const updated = await prisma.tripBooking.update({
        where: { id: booking.id },
        data: {
          settlementAllowed: false,
          settlementDeadline: null,
        },
      });

      return NextResponse.json({
        message: `Pelunasan untuk pesanan #${booking.orderNumber} berhasil dinonaktifkan.`,
        data: updated,
      });
    }

    // ─── AKSI AKTIVASI ────────────────────────────────────────────────────────────
    // 1. Cek status pembayaran dan status booking
    if (booking.status !== "CONFIRMED") {
      return NextResponse.json(
        {
          error: `Aktivasi pelunasan hanya dapat dilakukan untuk pesanan yang telah berstatus CONFIRMED (status saat ini: ${booking.status}).`,
        },
        { status: 400 }
      );
    }

    if (booking.paymentStatus === "UNPAID") {
      return NextResponse.json(
        {
          error:
            "Pesanan ini belum membayar uang muka (DP). Pelunasan hanya dapat dibuka setelah DP terbayar.",
        },
        { status: 400 }
      );
    }

    if (booking.paymentStatus === "FULLY_PAID") {
      return NextResponse.json(
        { error: "Pesanan ini sudah lunas sepenuhnya." },
        { status: 400 }
      );
    }

    if (booking.paymentStatus !== "PARTIALLY_PAID") {
      return NextResponse.json(
        {
          error: `Status pembayaran pesanan (${booking.paymentStatus}) tidak memenuhi syarat aktivasi pelunasan.`,
        },
        { status: 400 }
      );
    }

    // 2. Cek status approval last-minute
    if (booking.approvalStatus === "PENDING") {
      return NextResponse.json(
        {
          error:
            "Pesanan masih menunggu persetujuan admin untuk jadwal last-minute.",
        },
        { status: 400 }
      );
    }

    if (booking.approvalStatus === "REJECTED") {
      return NextResponse.json(
        { error: "Pesanan telah ditolak oleh admin." },
        { status: 400 }
      );
    }

    // 3. Cek sisa tagihan
    const remainingBalance =
      Number(booking.totalAmount) - Number(booking.paidAmount);
    if (remainingBalance <= 0) {
      return NextResponse.json(
        { error: "Tidak ada sisa tagihan yang perlu dilunasi pada pesanan ini." },
        { status: 400 }
      );
    }

    // 4. Periksa apakah terdapat transaksi pelunasan yang sedang pending
    const now = new Date();
    const activePendingSettlement = await prisma.tripPayment.findFirst({
      where: {
        bookingId: booking.id,
        purpose: "SETTLEMENT",
        status: "PENDING",
        OR: [
          { expiryTime: { gt: now } },
          { expiryTime: null },
        ],
      },
    });

    if (activePendingSettlement) {
      return NextResponse.json(
        {
          error:
            "Tidak dapat mengubah batas waktu pelunasan karena terdapat transaksi pembayaran pelunasan yang sedang aktif (pending). Silakan tunggu hingga transaksi selesai atau kedaluwarsa.",
        },
        { status: 400 }
      );
    }

    // 5. Validasi batas waktu pembayaran (payment deadline)
    if (!deadline) {
      return NextResponse.json(
        { error: "Batas waktu pelunasan (deadline) wajib diisi untuk mengaktifkan pelunasan." },
        { status: 400 }
      );
    }

    const parsedDeadline = new Date(deadline);
    if (isNaN(parsedDeadline.getTime())) {
      return NextResponse.json(
        { error: "Format batas waktu pembayaran tidak valid." },
        { status: 400 }
      );
    }
    if (parsedDeadline.getTime() <= Date.now()) {
      return NextResponse.json(
        {
          error:
            "Batas waktu pembayaran harus berupa tanggal dan waktu di masa depan.",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.tripBooking.update({
      where: { id: booking.id },
      data: {
        settlementAllowed: true,
        settlementActivatedAt: new Date(),
        settlementActivatedById: admin.id,
        settlementDeadline: parsedDeadline,
      },
      include: {
        settlementActivatedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return NextResponse.json({
      message: `Pelunasan untuk pesanan #${booking.orderNumber} berhasil diaktifkan.`,
      data: updated,
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error(
      "[POST /api/admin/trips/bookings/[id]/settlement error]:",
      error
    );
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memproses pengaturan pelunasan",
      },
      { status: 500 }
    );
  }
}
