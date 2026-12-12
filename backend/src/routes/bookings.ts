import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import {
  AuthenticatedRequest,
  USER_PUBLIC_SELECT,
  requireAdmin,
  requireAuth,
} from "../middleware/auth";
import { asyncHandler } from "../utils/asyncHandler";
import { HttpError } from "../utils/httpError";
import { parsePositiveIntId } from "../utils/validation";

export const bookingsRouter = Router();

function withReferenceCode<T extends { id: number }>(booking: T) {
  return {
    ...booking,
    referenceCode: `TKT-${String(booking.id).padStart(6, "0")}`,
  };
}

bookingsRouter.post(
  "/",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const eventId = parsePositiveIntId(req.body?.eventId);
    const seats = Number(req.body?.seats);

    if (!eventId || !Number.isInteger(seats) || seats <= 0) {
      res
        .status(400)
        .json({ error: "Valid eventId and positive integer seats are required" });
      return;
    }

    const booking = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.event.updateMany({
        where: {
          id: eventId,
          availableSeats: { gte: seats },
          date: { gt: now },
        },
        data: {
          availableSeats: { decrement: seats },
        },
      });

      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) {
        throw new HttpError(404, "Event not found");
      }

      if (updated.count === 0) {
        if (event.date.getTime() <= now.getTime()) {
          throw new HttpError(409, "Cannot book tickets for a past event");
        }
        throw new HttpError(409, "Not enough available seats");
      }

      return tx.booking.create({
        data: {
          userId: req.user!.id,
          eventId,
          seats,
          totalPriceCents: seats * event.priceCents,
          status: "CONFIRMED",
        },
        include: {
          event: true,
        },
      });
    });

    res.status(201).json({ booking: withReferenceCode(booking) });
  })
);

bookingsRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const bookings = await prisma.booking.findMany({
      where: { userId: req.user!.id },
      include: { event: true },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ bookings: bookings.map(withReferenceCode) });
  })
);

bookingsRouter.get(
  "/stats",
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const [totalEvents, confirmedAgg, cancelledCount] = await Promise.all([
      prisma.event.count(),
      prisma.booking.aggregate({
        where: { status: "CONFIRMED" },
        _count: { id: true },
        _sum: { seats: true, totalPriceCents: true },
      }),
      prisma.booking.count({ where: { status: "CANCELLED" } }),
    ]);

    const confirmedBookings = confirmedAgg._count.id;
    res.status(200).json({
      stats: {
        totalEvents,
        totalBookings: confirmedBookings + cancelledCount,
        confirmedBookings,
        cancelledBookings: cancelledCount,
        seatsSold: confirmedAgg._sum.seats ?? 0,
        totalRevenueCents: confirmedAgg._sum.totalPriceCents ?? 0,
      },
    });
  })
);

bookingsRouter.get(
  "/",
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const bookings = await prisma.booking.findMany({
      include: {
        event: true,
        user: { select: USER_PUBLIC_SELECT },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ bookings: bookings.map(withReferenceCode) });
  })
);

bookingsRouter.get(
  "/:id",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const bookingId = parsePositiveIntId(req.params.id);
    if (!bookingId) {
      res.status(400).json({ error: "Invalid booking id" });
      return;
    }

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: true,
        user: { select: USER_PUBLIC_SELECT },
      },
    });

    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }

    if (booking.userId !== req.user!.id && req.user!.role !== "ADMIN") {
      res
        .status(403)
        .json({ error: "You are not authorized to view this booking" });
      return;
    }

    res.status(200).json({ booking: withReferenceCode(booking) });
  })
);

bookingsRouter.patch(
  "/:id/cancel",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const bookingId = parsePositiveIntId(req.params.id);
    if (!bookingId) {
      res.status(400).json({ error: "Invalid booking id" });
      return;
    }

    const booking = await prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({
        where: { id: bookingId },
      });
      if (!existing) {
        throw new HttpError(404, "Booking not found");
      }

      if (existing.userId !== req.user!.id && req.user!.role !== "ADMIN") {
        throw new HttpError(
          403,
          "You are not authorized to cancel this booking"
        );
      }

      const updatedCount = await tx.booking.updateMany({
        where: { id: bookingId, status: "CONFIRMED" },
        data: { status: "CANCELLED" },
      });

      if (updatedCount.count === 0) {
        throw new HttpError(409, "Booking is already cancelled");
      }

      await tx.event.update({
        where: { id: existing.eventId },
        data: { availableSeats: { increment: existing.seats } },
      });

      return tx.booking.findUnique({
        where: { id: bookingId },
        include: { event: true },
      });
    });

    res
      .status(200)
      .json({ booking: booking ? withReferenceCode(booking) : null });
  })
);
