import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { TripUpdateSchema } from "@/lib/trip-validators";
import {
  parseTripDepositConfig,
  serializeTripDepositConfig,
  stripDepositConfigTag,
  type TripDepositConfig,
} from "@/lib/trip-service";
import { Prisma } from "@prisma/client";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;

    const trip = await prisma.trip.findUnique({
      where: { id },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
        itineraries: { orderBy: [{ dayNumber: "asc" }, { sortOrder: "asc" }] },
        packageTiers: { orderBy: { sortOrder: "asc" } },
        schedules: {
          orderBy: { departureDate: "desc" },
          include: {
            schedulePackages: {
              include: { packageTier: true },
            },
          },
        },
        _count: {
          select: { bookings: true },
        },
      },
    });

    if (!trip) {
      return NextResponse.json(
        { error: "Paket trip tidak ditemukan" },
        { status: 404 }
      );
    }

    const dp = parseTripDepositConfig(trip.termsAndConditions);
    const data = {
      ...trip,
      termsAndConditions: stripDepositConfigTag(trip.termsAndConditions),
      depositType: dp.type,
      depositValue: dp.value,
    };

    return NextResponse.json({ data });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;

    const body = await request.json();
    const parsed = TripUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi update paket trip gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.trip.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Paket trip tidak ditemukan" },
        { status: 404 }
      );
    }

    const { depositType, depositValue, ...updateFields } = parsed.data;

    let updatedTerms = updateFields.termsAndConditions;
    if (
      depositType !== undefined ||
      depositValue !== undefined ||
      updateFields.termsAndConditions !== undefined
    ) {
      const currentConfig = parseTripDepositConfig(existing.termsAndConditions);
      const newConfig: TripDepositConfig = {
        type: depositType ?? currentConfig.type,
        value: depositValue ?? currentConfig.value,
      };
      const baseTerms =
        updateFields.termsAndConditions !== undefined
          ? updateFields.termsAndConditions
          : existing.termsAndConditions;
      updatedTerms = serializeTripDepositConfig(baseTerms, newConfig);
    }

    const updated = await prisma.trip.update({
      where: { id },
      data: {
        ...updateFields,
        ...(updatedTerms !== undefined ? { termsAndConditions: updatedTerms } : {}),
        meetingPointLat:
          updateFields.meetingPointLat !== undefined
            ? updateFields.meetingPointLat !== null
              ? new Prisma.Decimal(updateFields.meetingPointLat)
              : null
            : undefined,
        meetingPointLng:
          updateFields.meetingPointLng !== undefined
            ? updateFields.meetingPointLng !== null
              ? new Prisma.Decimal(updateFields.meetingPointLng)
              : null
            : undefined,
      },
    });

    const dp = parseTripDepositConfig(updated.termsAndConditions);
    const responseData = {
      ...updated,
      termsAndConditions: stripDepositConfigTag(updated.termsAndConditions),
      depositType: dp.type,
      depositValue: dp.value,
    };

    return NextResponse.json({
      message: "Paket trip berhasil diperbarui",
      data: responseData,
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
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;

    const existing = await prisma.trip.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Paket trip tidak ditemukan" },
        { status: 404 }
      );
    }

    // Soft delete / archive
    const archived = await prisma.trip.update({
      where: { id },
      data: { status: "ARCHIVED" },
    });

    return NextResponse.json({
      message: "Paket trip berhasil diarsipkan",
      data: archived,
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}
