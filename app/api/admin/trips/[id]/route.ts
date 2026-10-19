import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { TripUpdateSchema } from "@/lib/trip-validators";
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

    return NextResponse.json({ data: trip });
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

    const updated = await prisma.trip.update({
      where: { id },
      data: {
        ...parsed.data,
        meetingPointLat:
          parsed.data.meetingPointLat !== undefined
            ? parsed.data.meetingPointLat !== null
              ? new Prisma.Decimal(parsed.data.meetingPointLat)
              : null
            : undefined,
        meetingPointLng:
          parsed.data.meetingPointLng !== undefined
            ? parsed.data.meetingPointLng !== null
              ? new Prisma.Decimal(parsed.data.meetingPointLng)
              : null
            : undefined,
      },
    });

    return NextResponse.json({
      message: "Paket trip berhasil diperbarui",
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
