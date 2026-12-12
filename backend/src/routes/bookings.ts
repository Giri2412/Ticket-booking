import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import {
  AuthenticatedRequest,
  USER_PUBLIC_SELECT,
  requireAdmin,
  requireAuth,
} from "../middleware/auth";
import { HttpError } from "../utils/httpError";
import { parsePositiveIntId } from "../utils/validation";

export const bookingsRouter = Router();

bookingsRouter.post(
  "/",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next) => {
    const eventId = parsePositiveIntId(req.body?.eventId);
    const seats = Number(req.body?.seats);

    if (!eventId || !Number.isInteger(seats) || seats <= 0) {
      res
        .status(400)
        .json({ error: "Valid eventId and positive integer seats are required" });
      return;
    }

    try {
      const booking = await prisma.$transaction(async (tx) => {
        const updated = await tx.event.updateMany({
          where: {
            id: eventId,
            availableSeats: { gte: seats },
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

      res.status(201).json({ booking });
    } catch (err) {
      next(err);
    }
  }
);

bookingsRouter.get(
  "/me",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const bookings = await prisma.booking.findMany({
      where: { userId: req.user!.id },
      include: { event: true },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ bookings });
  }
);

bookingsRouter.get(
  "/",
  requireAuth,
  requireAdmin,
  async (_req: AuthenticatedRequest, res: Response) => {
    const bookings = await prisma.booking.findMany({
      include: {
        event: true,
        user: { select: USER_PUBLIC_SELECT },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ bookings });
  }
);

bookingsRouter.patch(
  "/:id/cancel",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next) => {
    const bookingId = parsePositiveIntId(req.params.id);
    if (!bookingId) {
      res.status(400).json({ error: "Invalid booking id" });
      return;
    }

    try {
      const booking = await prisma.$transaction(async (tx) => {
        const existing = await tx.booking.findUnique({
          where: { id: bookingId },
        });
        if (!existing) {
          throw new HttpError(404, "Booking not found");
        }

        if (
          existing.userId !== req.user!.id &&
          req.user!.role !== "ADMIN"
        ) {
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

      res.status(200).json({ booking });
    } catch (err) {
      next(err);
    }
  }
);
