import { prisma } from "../lib/prisma";
import { HttpError } from "../utils/httpError";
import {
  validateCardInput,
  validateUpiId,
  verifyPaymentIntentToken,
} from "./paymentService";

export interface PaymentConfirmationInput {
  intentToken?: unknown;
  card?: unknown;
  upiId?: unknown;
}

export function withReferenceCode<T extends { id: number }>(booking: T) {
  return {
    ...booking,
    referenceCode: `TKT-${String(booking.id).padStart(6, "0")}`,
  };
}

export async function bookEventSeats(
  userId: number,
  eventId: number,
  seats: number,
  paymentInput?: PaymentConfirmationInput
) {
  if (!Number.isInteger(seats) || seats <= 0) {
    throw new HttpError(400, "Ticket count must be a whole number of at least 1");
  }

  let paymentMethod = "DIRECT";
  let paymentBrand: string | null = null;
  let paymentRef: string | null = null;
  let cardLast4: string | null = null;
  let discountCents = 0;
  let couponCode: string | null = null;
  let expectedFinalAmountCents: number | null = null;

  if (paymentInput?.intentToken !== undefined && paymentInput.intentToken !== "") {
    if (typeof paymentInput.intentToken !== "string") {
      throw new HttpError(400, "Invalid payment intent token");
    }
    const claim = verifyPaymentIntentToken(paymentInput.intentToken, {
      userId,
      eventId,
      tickets: seats,
    });

    paymentMethod = claim.paymentMethod;
    paymentRef = claim.paymentRef;
    discountCents = claim.discountCents;
    couponCode = claim.couponCode;
    expectedFinalAmountCents = claim.finalAmountCents;

    if (claim.paymentMethod === "CARD") {
      const verifiedCard = validateCardInput(paymentInput.card);
      paymentBrand = verifiedCard.brand;
      cardLast4 = verifiedCard.last4;
    } else if (claim.paymentMethod === "UPI_ID") {
      const upi = validateUpiId(paymentInput.upiId ?? claim.upiId);
      if (claim.upiId && upi !== claim.upiId) {
        throw new HttpError(400, "UPI ID does not match payment intent");
      }
      paymentBrand = "UPI";
    } else {
      paymentBrand = "UPI";
    }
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

    if (couponCode) {
      const coupon = await tx.coupon.findUnique({ where: { code: couponCode } });
      if (
        !coupon ||
        !coupon.active ||
        (coupon.expiresAt && coupon.expiresAt.getTime() <= now.getTime()) ||
        coupon.usedCount >= coupon.maxUses
      ) {
        throw new HttpError(409, `Coupon '${couponCode}' is no longer valid`);
      }

      const inc = await tx.coupon.updateMany({
        where: { code: couponCode, usedCount: coupon.usedCount },
        data: { usedCount: { increment: 1 } },
      });
      if (inc.count === 0) {
        throw new HttpError(409, `Coupon '${couponCode}' redemption conflict`);
      }
    }

    const subtotalCents = seats * event.priceCents;
    const totalPriceCents =
      expectedFinalAmountCents !== null
        ? expectedFinalAmountCents
        : subtotalCents;

    return tx.booking.create({
      data: {
        userId,
        eventId,
        seats,
        totalPriceCents,
        discountCents,
        couponCode,
        paymentMethod,
        paymentBrand,
        paymentRef,
        paymentStatus: "PAID",
        cardLast4,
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
