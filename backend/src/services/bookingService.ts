import { prisma } from "../lib/prisma";
import { HttpError } from "../utils/httpError";

export function withReferenceCode<T extends { id: number }>(booking: T) {
  return {
    ...booking,
    referenceCode: `TKT-${String(booking.id).padStart(6, "0")}`,
  };
}

export async function bookEventSeats(
  userId: number,
  eventId: number,
  seats: number
) {
  if (!Number.isInteger(seats) || seats <= 0) {
    throw new HttpError(400, "Ticket count must be a whole number of at least 1");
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
        userId,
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

  return withReferenceCode(booking);
}

export async function cancelUserBooking(userId: number, bookingId: number) {
  const booking = await prisma.$transaction(async (tx) => {
    const existing = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });
    if (!existing) {
      throw new HttpError(404, "Booking not found");
    }

    if (existing.userId !== userId) {
      throw new HttpError(
        403,
        "Only the user who made this booking can cancel it"
      );
    }

    if (existing.event.date.getTime() <= Date.now()) {
      throw new HttpError(
        409,
        "Cannot cancel booking after the event has started"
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

  return booking ? withReferenceCode(booking) : null;
}
