import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { TripCreateSchema } from "@/lib/trip-validators";
import { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const category = searchParams.get("category");
    const search = searchParams.get("search")?.trim();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const perPage = Math.min(50, Math.max(1, parseInt(searchParams.get("perPage") || "20", 10)));

    const where: Prisma.TripWhereInput = {};

    if (status) {
      where.status = status as Prisma.EnumTripStatusFilter["equals"];
    }

    if (category) {
      where.category = { equals: category, mode: "insensitive" };
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, trips] = await Promise.all([
      prisma.trip.count({ where }),
      prisma.trip.findMany({
        where,
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          packageTiers: {
            where: { isActive: true },
            orderBy: { basePrice: "asc" },
            select: {
              id: true,
              name: true,
              basePrice: true,
              pricingType: true,
            },
          },
          _count: {
            select: {
              packageTiers: true,
              schedules: true,
              bookings: true,
            },
          },
        },
      }),
    ]);

    return NextResponse.json({
      data: trips,
      pagination: {
        page,
        perPage,
        total,
        totalPages: Math.ceil(total / perPage),
      },
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();

    const body = await request.json();
    const parsed = TripCreateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi data paket trip gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    // Check slug uniqueness
    const existing = await prisma.trip.findUnique({
      where: { slug: parsed.data.slug },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Slug sudah digunakan oleh paket wisata lain" },
        { status: 409 }
      );
    }

    const trip = await prisma.trip.create({
      data: {
        ...parsed.data,
        meetingPointLat: parsed.data.meetingPointLat
          ? new Prisma.Decimal(parsed.data.meetingPointLat)
          : null,
        meetingPointLng: parsed.data.meetingPointLng
          ? new Prisma.Decimal(parsed.data.meetingPointLng)
          : null,
      },
    });

    return NextResponse.json(
      { message: "Paket trip berhasil dibuat", data: trip },
      { status: 201 }
    );
  } catch (error) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error("[POST /api/admin/trips error]:", error);
    return NextResponse.json(
      { error: "Gagal membuat paket wisata trip" },
      { status: 500 }
    );
  }
}
