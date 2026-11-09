import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { TripPackageTierUpdateSchema } from "@/lib/trip-validators";
import { Prisma } from "@prisma/client";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; tierId: string }> }
) {
  try {
    await requireAdmin();
    const { id: tripId, tierId } = await params;

    const tier = await prisma.tripPackageTier.findFirst({
      where: { id: tierId, tripId },
      include: {
        _count: {
          select: {
            bookingItems: true,
            schedulePackages: true,
          },
        },
      },
    });

    if (!tier) {
      return NextResponse.json(
        { error: "Variasi paket tier tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({ data: tier });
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
  { params }: { params: Promise<{ id: string; tierId: string }> }
) {
  try {
    await requireAdmin();
    const { id: tripId, tierId } = await params;

    const existing = await prisma.tripPackageTier.findFirst({
      where: { id: tierId, tripId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Variasi paket tier tidak ditemukan" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = TripPackageTierUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi pembaruan variasi paket tier gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updateData: Prisma.TripPackageTierUpdateInput = {};

    if (parsed.data.name !== undefined) {
      updateData.name = parsed.data.name;
    }
    if (parsed.data.description !== undefined) {
      updateData.description = parsed.data.description;
    }
    if (parsed.data.pricingType !== undefined) {
      updateData.pricingType = parsed.data.pricingType;
    }
    if (parsed.data.basePrice !== undefined) {
      updateData.basePrice = new Prisma.Decimal(parsed.data.basePrice);
    }
    if (parsed.data.minParticipants !== undefined) {
      updateData.minParticipants = parsed.data.minParticipants;
    }
    if (parsed.data.maxParticipants !== undefined) {
      updateData.maxParticipants = parsed.data.maxParticipants;
    }
    if (parsed.data.seatsPerUnit !== undefined) {
      updateData.seatsPerUnit = parsed.data.seatsPerUnit;
    }
    if (parsed.data.facilities !== undefined) {
      updateData.facilities = parsed.data.facilities;
    }
    if (parsed.data.sortOrder !== undefined) {
      updateData.sortOrder = parsed.data.sortOrder;
    }
    if (parsed.data.isActive !== undefined) {
      updateData.isActive = parsed.data.isActive;
    }

    const updated = await prisma.tripPackageTier.update({
      where: { id: tierId },
      data: updateData,
      include: {
        _count: {
          select: {
            bookingItems: true,
            schedulePackages: true,
          },
        },
      },
    });

    return NextResponse.json({
      message: "Variasi paket berhasil diperbarui",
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
  { params }: { params: Promise<{ id: string; tierId: string }> }
) {
  try {
    await requireAdmin();
    const { id: tripId, tierId } = await params;

    const tier = await prisma.tripPackageTier.findFirst({
      where: { id: tierId, tripId },
      include: {
        _count: {
          select: {
            bookingItems: true,
            schedulePackages: true,
          },
        },
      },
    });

    if (!tier) {
      return NextResponse.json(
        { error: "Variasi paket tier tidak ditemukan" },
        { status: 404 }
      );
    }

    // Safeguard: Check if this tier has any booking history
    if (tier._count.bookingItems > 0) {
      return NextResponse.json(
        {
          error: `Variasi paket tidak dapat dihapus karena sudah memiliki riwayat pemesanan (${tier._count.bookingItems} transaksi). Anda dapat menonaktifkan status variasi ini agar tidak dapat dipilih lagi.`,
        },
        { status: 400 }
      );
    }

    // Safely delete tier
    await prisma.tripPackageTier.delete({
      where: { id: tierId },
    });

    return NextResponse.json({
      message: "Variasi paket berhasil dihapus",
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

