import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const approvalStatus = searchParams.get("approvalStatus");
    const tripId = searchParams.get("tripId");
    const search = searchParams.get("search")?.trim();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const perPage = Math.min(50, Math.max(1, parseInt(searchParams.get("perPage") || "20", 10)));

    const where: Prisma.TripBookingWhereInput = {};

    if (status === "LATE_SETTLEMENT") {
      where.paymentStatus = "PARTIALLY_PAID";
      where.settlementDeadline = { lt: new Date() };
      where.status = { notIn: ["CANCELLED", "COMPLETED"] };
    } else if (status) {
      where.status = status as Prisma.EnumTripBookingStatusFilter["equals"];
    }

    if (approvalStatus) {
      where.approvalStatus = approvalStatus as Prisma.EnumTripBookingApprovalFilter["equals"];
    }

    if (tripId) {
      where.tripId = tripId;
    }

    if (search) {
      where.OR = [
        { orderNumber: { contains: search, mode: "insensitive" } },
        { customerName: { contains: search, mode: "insensitive" } },
        { customerEmail: { contains: search, mode: "insensitive" } },
        { customerPhone: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, bookings] = await Promise.all([
      prisma.tripBooking.count({ where }),
      prisma.tripBooking.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          trip: {
            select: {
              id: true,
              title: true,
              slug: true,
              category: true,
            },
          },
          schedule: {
            select: {
              id: true,
              departureDate: true,
              returnDate: true,
              status: true,
            },
          },
          buyer: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
          settlementActivatedBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          items: true,
          payments: {
            orderBy: { createdAt: "desc" },
          },
          refunds: {
            orderBy: { createdAt: "desc" },
          },
        },
      }),
    ]);

    return NextResponse.json({
      data: bookings,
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
