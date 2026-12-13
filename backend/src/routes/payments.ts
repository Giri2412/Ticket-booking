import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import {
  AuthenticatedRequest,
  requireAdmin,
  requireAuth,
} from "../middleware/auth";
import {
  createPaymentIntent,
  validateCouponForSubtotal,
} from "../services/paymentService";
import { asyncHandler } from "../utils/asyncHandler";
import { parsePositiveIntId, readTrimmedString } from "../utils/validation";

export const paymentsRouter = Router();
export const couponsRouter = Router();

paymentsRouter.post(
  "/create-intent",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const eventId = parsePositiveIntId(req.body?.eventId);
    const tickets = Number(req.body?.tickets ?? req.body?.seats);
    if (!eventId) {
      res.status(400).json({ error: "Valid eventId is required" });
      return;
    }

    const intent = await createPaymentIntent({
      userId: req.user!.id,
      eventId,
      tickets,
      paymentMethod: req.body?.paymentMethod,
      couponCode: req.body?.couponCode,
      upiId: req.body?.upiId,
    });

    res.status(200).json({ intent });
  })
);

couponsRouter.post(
  "/validate",
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const eventId = parsePositiveIntId(req.body?.eventId);
    const tickets = Number(req.body?.tickets ?? 1);
    if (!eventId || !Number.isInteger(tickets) || tickets <= 0) {
      res
        .status(400)
        .json({ error: "Valid eventId and positive integer tickets required" });
      return;
    }

    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event) {
      res.status(404).json({ error: "Event not found" });
      return;
    }

    const subtotalCents = tickets * event.priceCents;
    const applied = await validateCouponForSubtotal(
      req.body?.code,
      subtotalCents
    );

    res.status(200).json({
      coupon: {
        code: applied.coupon.code,
        discountType: applied.coupon.discountType,
        value: applied.coupon.value,
      },
      subtotalCents,
      discountCents: applied.discountCents,
      finalAmountCents: applied.finalAmountCents,
    });
  })
);

couponsRouter.get(
  "/",
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res: Response) => {
    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: "desc" },
    });
    res.status(200).json({ coupons });
  })
);

couponsRouter.post(
  "/",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const code = readTrimmedString(req.body?.code).toUpperCase();
    const discountType =
      readTrimmedString(req.body?.discountType).toUpperCase() || "PERCENT";
    const value = Number(req.body?.value);
    const maxUses = Number(req.body?.maxUses ?? 100);

    if (
      !code ||
      (discountType !== "PERCENT" && discountType !== "FIXED") ||
      !Number.isInteger(value) ||
      value <= 0 ||
      (discountType === "PERCENT" && value > 100) ||
      !Number.isInteger(maxUses) ||
      maxUses <= 0
    ) {
      res.status(400).json({
        error:
          "Valid code, discountType (PERCENT or FIXED), positive integer value, and maxUses required",
      });
      return;
    }

    const existing = await prisma.coupon.findUnique({ where: { code } });
    if (existing) {
      res.status(409).json({ error: `Coupon '${code}' already exists` });
      return;
    }

    const coupon = await prisma.coupon.create({
      data: {
        code,
        discountType,
        value,
        maxUses,
        active: true,
      },
    });
    res.status(201).json({ coupon });
  })
);
