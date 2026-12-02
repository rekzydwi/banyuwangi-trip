import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { TripScheduleUpdateSchema } from "@/lib/trip-validators";
import { calculateH2BookingCutoff } from "@/lib/trip-service";
import { Prisma } from "@prisma/client";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; scheduleId: string }> }
) {
  try {
    await requireAdmin();
    const { id: tripId, scheduleId } = await params;

    const schedule = await prisma.tripSchedule.findFirst({
      where: { id: scheduleId, tripId },
      include: {
        schedulePackages: {
          include: {
            packageTier: true,
          },
        },
        _count: {
          select: {
            bookings: true,
          },
        },
      },
    });

    if (!schedule) {
      return NextResponse.json(
        { error: "Jadwal keberangkatan tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({ data: schedule });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; scheduleId: string }> }
) {
  try {
    await requireAdmin();
    const { id: tripId, scheduleId } = await params;

    const existing = await prisma.tripSchedule.findFirst({
      where: { id: scheduleId, tripId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Jadwal keberangkatan tidak ditemukan" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = TripScheduleUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi pembaruan jadwal trip gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    // Departure date check against cutoff (Kebijakan H-2)
    const newDepDate = parsed.data.departureDate ?? existing.departureDate;
    const newCutoff =
      parsed.data.bookingCutoffAt !== undefined
        ? parsed.data.bookingCutoffAt
        : parsed.data.departureDate !== undefined
        ? calculateH2BookingCutoff(newDepDate)
        : existing.bookingCutoffAt;

    if (newDepDate <= newCutoff) {
      return NextResponse.json(
        {
          error:
            "Batas waktu cutoff reservasi (bookingCutoffAt) harus sebelum waktu keberangkatan (departureDate)",
        },
        { status: 400 }
      );
    }

    const effectiveReturnDate =
      parsed.data.returnDate !== undefined ? parsed.data.returnDate : existing.returnDate;
    if (effectiveReturnDate && effectiveReturnDate < newDepDate) {
      return NextResponse.json(
        {
          error:
            "Waktu kepulangan (returnDate) harus setelah atau sama dengan waktu keberangkatan (departureDate)",
        },
        { status: 400 }
      );
    }

    const updateData: Prisma.TripScheduleUpdateInput = {};

    if (parsed.data.departureDate !== undefined) {
      updateData.departureDate = parsed.data.departureDate;
    }
    if (parsed.data.returnDate !== undefined) {
      updateData.returnDate = parsed.data.returnDate ?? null;
    }
    if (parsed.data.maxQuota !== undefined) {
      updateData.maxQuota = parsed.data.maxQuota;
    }
    if (parsed.data.bookingCutoffAt !== undefined) {
      updateData.bookingCutoffAt = parsed.data.bookingCutoffAt;
    } else if (parsed.data.departureDate !== undefined) {
      updateData.bookingCutoffAt = newCutoff;
    }
    if (parsed.data.allowLastMinute !== undefined) {
      updateData.allowLastMinute = parsed.data.allowLastMinute;
    }
    if (parsed.data.requiresApprovalIfLastMinute !== undefined) {
      updateData.requiresApprovalIfLastMinute = parsed.data.requiresApprovalIfLastMinute;
    }
    if (parsed.data.status !== undefined) {
      updateData.status = parsed.data.status;
    }
    if (parsed.data.notes !== undefined) {
      updateData.notes = parsed.data.notes ? parsed.data.notes.trim() || null : null;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.tripSchedule.update({
        where: { id: scheduleId },
        data: updateData,
      });

      // Handle package tier overrides update if provided
      if (parsed.data.packages && Array.isArray(parsed.data.packages)) {
        for (const pkg of parsed.data.packages) {
          await tx.tripSchedulePackage.upsert({
            where: {
              scheduleId_packageTierId: {
                scheduleId,
                packageTierId: pkg.packageTierId,
              },
            },
            create: {
              scheduleId,
              packageTierId: pkg.packageTierId,
              priceOverride: pkg.priceOverride ? new Prisma.Decimal(pkg.priceOverride) : null,
              isAvailable: pkg.isAvailable ?? true,
            },
            update: {
              priceOverride: pkg.priceOverride !== undefined
                ? (pkg.priceOverride ? new Prisma.Decimal(pkg.priceOverride) : null)
                : undefined,
              isAvailable: pkg.isAvailable !== undefined ? pkg.isAvailable : undefined,
            },
          });
        }
      }

      return tx.tripSchedule.findUnique({
        where: { id: scheduleId },
        include: {
          schedulePackages: {
            include: { packageTier: true },
          },
          _count: {
            select: { bookings: true },
          },
        },
      });
    });

    return NextResponse.json({
      message: "Jadwal keberangkatan berhasil diperbarui",
      data: updated,
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; scheduleId: string }> }
) {
  try {
    await requireAdmin();
    const { id: tripId, scheduleId } = await params;

    const schedule = await prisma.tripSchedule.findFirst({
      where: { id: scheduleId, tripId },
      include: {
        _count: {
          select: {
            bookings: true,
          },
        },
      },
    });

    if (!schedule) {
      return NextResponse.json(
        { error: "Jadwal keberangkatan tidak ditemukan" },
        { status: 404 }
      );
    }

    // Safeguard: Check if this schedule has any booking history
    if (schedule._count.bookings > 0) {
      return NextResponse.json(
        {
          error: `Jadwal keberangkatan tidak dapat dihapus karena sudah memiliki riwayat pemesanan (${schedule._count.bookings} transaksi). Anda dapat mengubah status jadwal menjadi Dibatalkan (CANCELLED) atau Ditutup (CLOSED).`,
        },
        { status: 400 }
      );
    }

    // Safely delete schedule (cascades schedulePackages)
    await prisma.tripSchedule.delete({
      where: { id: scheduleId },
    });

    return NextResponse.json({
      message: "Jadwal keberangkatan berhasil dihapus",
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

