import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { getJwtSecret } from "../middleware/auth";
import { HttpError } from "../utils/httpError";
import { readTrimmedString } from "../utils/validation";

export type PaymentMethod = "QR_UPI" | "UPI_ID" | "CARD";
export type CardBrand = "VISA" | "RUPAY" | "MASTERCARD";

export interface VerifiedPaymentClaim {
  kind: "payment_intent";
  userId: number;
  eventId: number;
  tickets: number;
  subtotalCents: number;
  discountCents: number;
  finalAmountCents: number;
  couponCode: string | null;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  upiId?: string;
}

const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9]{2,32}$/;

export function validateUpiId(raw: unknown): string {
  const upiId = readTrimmedString(raw).toLowerCase();
  if (!UPI_REGEX.test(upiId)) {
    throw new HttpError(
      400,
      "Valid UPI ID is required (for example: name@okaxis or user@ybl)"
    );
  }
  return upiId;
}

export function detectCardBrand(digits: string): CardBrand | null {
  if (/^(60|6521|6522|81|82|508)/.test(digits) && digits.length === 16) {
    return "RUPAY";
  }
  if (
    /^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(digits) &&
    digits.length === 16
  ) {
    return "MASTERCARD";
  }
  if (/^4/.test(digits) && [13, 16, 19].includes(digits.length)) {
    return "VISA";
  }
  return null;
}

export function passesLuhn(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let doubleDigit = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (doubleDigit) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}

export function validateCardInput(rawCard: unknown): {
  brand: CardBrand;
  last4: string;
} {
  if (!rawCard || typeof rawCard !== "object") {
    throw new HttpError(400, "Card details are required");
  }
  const card = rawCard as Record<string, unknown>;
  const rawNumber = readTrimmedString(card.number).replace(/[\s-]/g, "");
  const holderName = readTrimmedString(card.holderName);
  const expiry = readTrimmedString(card.expiry);
  const cvv = readTrimmedString(card.cvv);

  if (!holderName) {
    throw new HttpError(400, "Cardholder name is required");
  }

  if (!passesLuhn(rawNumber)) {
    throw new HttpError(400, "Invalid card number");
  }

  const brand = detectCardBrand(rawNumber);
  if (!brand) {
    throw new HttpError(
      400,
      "Only Visa, RuPay, and Mastercard cards are supported"
    );
  }

  const expiryMatch = /^(\d{2})\/(\d{2}|\d{4})$/.exec(expiry);
  if (!expiryMatch) {
    throw new HttpError(400, "Card expiry must be in MM/YY format");
  }
  const expMonth = Number(expiryMatch[1]);
  const expYearRaw = Number(expiryMatch[2]);
  const expYear = expYearRaw < 100 ? 2000 + expYearRaw : expYearRaw;
  if (expMonth < 1 || expMonth > 12) {
    throw new HttpError(400, "Invalid card expiry month");
  }
  const now = new Date();
  if (
    expYear < now.getFullYear() ||
    (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)
  ) {
    throw new HttpError(400, "Card has expired");
  }

  if (!/^\d{3,4}$/.test(cvv)) {
    throw new HttpError(400, "Valid 3 or 4 digit CVV is required");
  }

  return {
    brand,
    last4: rawNumber.slice(-4),
  };
}

export async function validateCouponForSubtotal(
  rawCode: unknown,
  subtotalCents: number
) {
  const code = readTrimmedString(rawCode).toUpperCase();
  if (!code) {
    throw new HttpError(400, "Coupon code is required");
  }

  const coupon = await prisma.coupon.findUnique({ where: { code } });
  if (!coupon || !coupon.active) {
    throw new HttpError(404, `Coupon '${code}' is invalid or inactive`);
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() <= Date.now()) {
    throw new HttpError(409, `Coupon '${code}' has expired`);
  }
  if (coupon.usedCount >= coupon.maxUses) {
    throw new HttpError(409, `Coupon '${code}' redemption limit reached`);
  }

  const rawDiscount =
    coupon.discountType === "PERCENT"
      ? Math.floor((subtotalCents * coupon.value) / 100)
      : coupon.value;
  const discountCents = Math.max(0, Math.min(subtotalCents, rawDiscount));

  return {
    coupon,
    discountCents,
    finalAmountCents: subtotalCents - discountCents,
  };
}

export async function createPaymentIntent(params: {
  userId: number;
  eventId: number;
  tickets: number;
  paymentMethod: unknown;
  couponCode?: unknown;
  upiId?: unknown;
}) {
  const method = readTrimmedString(params.paymentMethod).toUpperCase();
  if (method !== "QR_UPI" && method !== "UPI_ID" && method !== "CARD") {
    throw new HttpError(
      400,
      "paymentMethod must be QR_UPI, UPI_ID, or CARD"
    );
  }

  if (!Number.isInteger(params.tickets) || params.tickets <= 0) {
    throw new HttpError(400, "tickets must be a whole number of at least 1");
  }

  const event = await prisma.event.findUnique({
    where: { id: params.eventId },
  });
  if (!event) {
    throw new HttpError(404, "Event not found");
  }
  if (event.date.getTime() <= Date.now()) {
    throw new HttpError(409, "Cannot pay for a past event");
  }
  if (event.availableSeats < params.tickets) {
    throw new HttpError(409, "Not enough available seats");
  }

  let validatedUpiId: string | undefined;
  if (method === "UPI_ID") {
    validatedUpiId = validateUpiId(params.upiId);
  }

  const subtotalCents = params.tickets * event.priceCents;
  let discountCents = 0;
  let couponCode: string | null = null;
  let finalAmountCents = subtotalCents;

  const rawCoupon = readTrimmedString(params.couponCode);
  if (rawCoupon) {
    const applied = await validateCouponForSubtotal(rawCoupon, subtotalCents);
    discountCents = applied.discountCents;
    couponCode = applied.coupon.code;
    finalAmountCents = applied.finalAmountCents;
  }

  const paymentRef = `PAY-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const claim: VerifiedPaymentClaim = {
    kind: "payment_intent",
    userId: params.userId,
    eventId: params.eventId,
    tickets: params.tickets,
    subtotalCents,
    discountCents,
    finalAmountCents,
    couponCode,
    paymentMethod: method as PaymentMethod,
    paymentRef,
    ...(validatedUpiId ? { upiId: validatedUpiId } : {}),
  };

  const intentToken = jwt.sign(claim, getJwtSecret(), { expiresIn: "15m" });
  const amountStr = (finalAmountCents / 100).toFixed(2);
  const upiUri = `upi://pay?pa=eventora@upi&pn=Eventora%20Box%20Office&tr=${encodeURIComponent(
    paymentRef
  )}&am=${amountStr}&cu=USD&tn=${encodeURIComponent(
    `${event.code} (${params.tickets} tickets)`
  )}`;

  return {
    ...claim,
    upiUri,
    intentToken,
  };
}

export function verifyPaymentIntentToken(
  token: string,
  expected: { userId: number; eventId: number; tickets: number }
): VerifiedPaymentClaim {
  let decoded: VerifiedPaymentClaim;
  try {
    decoded = jwt.verify(
      token,
      getJwtSecret()
    ) as unknown as VerifiedPaymentClaim;
  } catch {
    throw new HttpError(400, "Invalid or expired payment intent token");
  }

  if (
    decoded.kind !== "payment_intent" ||
    decoded.userId !== expected.userId ||
    decoded.eventId !== expected.eventId ||
    decoded.tickets !== expected.tickets
  ) {
    throw new HttpError(
      400,
      "Payment intent does not match user, event, or ticket count"
    );
  }

  return decoded;
}
