import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import {
  AuthenticatedRequest,
  USER_PUBLIC_SELECT,
  requireAdmin,
  requireAuth,
} from "../middleware/auth";
import {
  bookEventSeats,
  cancelUserBooking,
  withReferenceCode,
} from "../services/bookingService";
import { asyncHandler } from "../utils/asyncHandler";
import { parsePositiveIntId } from "../utils/validation";

export const bookingsRouter = Router();

bookingsRouter.post(
  "/",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const eventId = parsePositiveIntId(req.body?.eventId);
    const seats = Number(req.body?.seats ?? req.body?.tickets);

    if (!eventId || !Number.isInteger(seats) || seats <= 0) {
      res
        .status(400)
        .json({ error: "Valid eventId and positive integer seats are required" });
      return;
    }

    const booking = await bookEventSeats(req.user!.id, eventId, seats, {
      intentToken: req.body?.intentToken,
      card: req.body?.card,
      upiId: req.body?.upiId,
    });
    res.status(201).json({ booking });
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

const cancelHandler = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const bookingId = parsePositiveIntId(req.params.id);
    if (!bookingId) {
      res.status(400).json({ error: "Invalid booking id" });
      return;
    }

    const booking = await cancelUserBooking(req.user!.id, bookingId);
    res.status(200).json({ booking });
  }
);

bookingsRouter.post("/:id/cancel", requireAuth, cancelHandler);
bookingsRouter.patch("/:id/cancel", requireAuth, cancelHandler);
