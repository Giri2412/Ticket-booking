import { useMemo, useState } from "react";
import { api, formatCurrency } from "../api";
import type {
  BookingItem,
  CardBrand,
  CouponValidation,
  EventItem,
  PaymentIntent,
  PaymentMethod,
} from "../types";
import { encodeQrMatrix } from "../utils/qrMatrix";

type CheckoutStep = "SEATS" | "PAYMENT" | "CONFIRMED";

interface PaymentModalProps {
  token: string;
  event: EventItem;
  onClose: () => void;
  onSuccess: (tickets: number) => Promise<void>;
  onViewBookings?: () => void;
}

function detectCardBrandClient(digits: string): CardBrand | null {
  if (/^(60|6521|6522|81|82|508)/.test(digits)) return "RUPAY";
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(digits)) {
    return "MASTERCARD";
  }
  if (/^4/.test(digits)) return "VISA";
  return null;
}

function formatCardInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

function formatExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function PaymentModal({
  token,
  event,
  onClose,
  onSuccess,
  onViewBookings,
}: PaymentModalProps) {
  const [step, setStep] = useState<CheckoutStep>("SEATS");
  const [tickets, setTickets] = useState(1);

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidation | null>(
    null
  );
  const [couponMsg, setCouponMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [method, setMethod] = useState<PaymentMethod>("QR_UPI");
  const [qrIntent, setQrIntent] = useState<PaymentIntent | null>(null);

  const [upiId, setUpiId] = useState("");
  const [upiPopupIntent, setUpiPopupIntent] = useState<PaymentIntent | null>(
    null
  );

  const [holderName, setHolderName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");

  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subtotalCents = tickets * event.priceCents;
  const discountCents = appliedCoupon
    ? appliedCoupon.coupon.discountType === "PERCENT"
      ? Math.floor((subtotalCents * appliedCoupon.coupon.value) / 100)
      : Math.min(subtotalCents, appliedCoupon.coupon.value)
    : 0;
  const finalAmountCents = subtotalCents - discountCents;

  const cleanDigits = cardNumber.replace(/\D/g, "");
  const detectedBrand = detectCardBrandClient(cleanDigits);

  const qrMatrix = useMemo(
    () => (qrIntent ? encodeQrMatrix(qrIntent.upiUri) : null),
    [qrIntent]
  );

  const quickSeatOptions = [1, 2, 4, 6].filter(
    (count) => count <= event.availableSeats
  );

  async function handleApplyCoupon() {
    if (!couponInput.trim()) return;
    setCheckingCoupon(true);
    setCouponMsg(null);
    setError(null);
    try {
      const res = await api.validateCoupon(token, {
        code: couponInput.trim(),
        eventId: event.id,
        tickets,
      });
      setAppliedCoupon(res);
      setCouponMsg({
        ok: true,
        text: `${res.coupon.code} applied (-${formatCurrency(res.discountCents)})`,
      });
      setQrIntent(null);
      setUpiPopupIntent(null);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Invalid coupon",
      });
    } finally {
      setCheckingCoupon(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponMsg(null);
    setQrIntent(null);
    setUpiPopupIntent(null);
  }

  function handleTicketChange(next: number) {
    setTickets(next);
    setQrIntent(null);
    setUpiPopupIntent(null);
  }

  async function fetchQrIntent() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.createPaymentIntent(token, {
        eventId: event.id,
        tickets,
        paymentMethod: "QR_UPI",
        couponCode: appliedCoupon?.coupon.code,
      });
      setQrIntent(res.intent);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate payment QR"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmSeats() {
    if (tickets < 1 || tickets > event.availableSeats) {
      setError(`Select between 1 and ${event.availableSeats} seats.`);
      return;
    }
    setError(null);
    setStep("PAYMENT");
    if (method === "QR_UPI" && !qrIntent) {
      await fetchQrIntent();
    }
  }

  async function handleSelectMethod(nextMethod: PaymentMethod) {
    setMethod(nextMethod);
    setError(null);
    if (nextMethod === "QR_UPI" && !qrIntent) {
      await fetchQrIntent();
    }
  }

  function handleEditSeats() {
    setError(null);
    setQrIntent(null);
    setUpiPopupIntent(null);
    setStep("SEATS");
  }

  async function finalizeBooking(booking: BookingItem) {
    setConfirmedBooking(booking);
    setStep("CONFIRMED");
    await onSuccess(tickets);
  }

  async function handleConfirmQrPayment() {
    if (!qrIntent) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.bookEvent(token, event.id, {
        tickets,
        intentToken: qrIntent.intentToken,
      });
      await finalizeBooking(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendUpiCollect() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.createPaymentIntent(token, {
        eventId: event.id,
        tickets,
        paymentMethod: "UPI_ID",
        upiId,
        couponCode: appliedCoupon?.coupon.code,
      });
      setUpiPopupIntent(res.intent);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send UPI request"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveUpiCollect() {
    if (!upiPopupIntent) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.bookEvent(token, event.id, {
        tickets,
        intentToken: upiPopupIntent.intentToken,
        upiId: upiPopupIntent.upiId,
      });
      await finalizeBooking(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : "UPI payment failed");
    } finally {
      setBusy(false);
    }
  }

  async function handlePayWithCard() {
    setBusy(true);
    setError(null);
    try {
      const intentRes = await api.createPaymentIntent(token, {
        eventId: event.id,
        tickets,
        paymentMethod: "CARD",
        couponCode: appliedCoupon?.coupon.code,
      });
      const res = await api.bookEvent(token, event.id, {
        tickets,
        intentToken: intentRes.intent.intentToken,
        card: {
          holderName,
          number: cleanDigits,
          expiry,
          cvv,
        },
      });
      await finalizeBooking(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Card payment failed");
    } finally {
      setBusy(false);
    }
  }

  const stepIndex = step === "SEATS" ? 1 : step === "PAYMENT" ? 2 : 3;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#111827]/55 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#111827]/12 bg-[#ffffff] shadow-[0_20px_50px_rgba(17,24,39,0.22)]">
        {/* Top Modal Header + Progress Stepper */}
        <div className="border-b border-[#111827]/10 bg-[#f5f7fa]/80 px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#1d4ed8]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1d4ed8]">
                  {event.code}
                </span>
                <span className="text-xs font-medium capitalize text-[#6b7487]">
                  {event.category}
                </span>
              </div>
              <h3
                id="checkout-modal-title"
                className="mt-1 font-display text-xl text-[#111827]"
              >
                {event.title}
              </h3>
              <p className="mt-0.5 text-xs text-[#4b5565]">
                {event.venue} · {new Date(event.date).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#111827]/12 bg-[#ffffff] px-3 py-1.5 text-xs font-medium text-[#4b5565] hover:bg-[#eceff4] hover:text-[#111827]"
            >
              Close
            </button>
          </div>

          <nav
            aria-label="Booking progress"
            className="mt-4 grid grid-cols-3 gap-2 text-xs"
          >
            {[
              { idx: 1, label: "1. Confirm Seats" },
              { idx: 2, label: "2. Payment" },
              { idx: 3, label: "3. Pass Issued" },
            ].map((item) => {
              const isDone = stepIndex > item.idx;
              const isCurrent = stepIndex === item.idx;
              return (
                <div
                  key={item.idx}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                    isCurrent
                      ? "border-[#1d4ed8] bg-[#ffffff] text-[#1d4ed8] shadow-[0_1px_2px_rgba(17,24,39,0.06)]"
                      : isDone
                        ? "border-[#16a34a]/30 bg-[#ecfdf5] text-[#16a34a]"
                        : "border-transparent bg-[#eceff4]/70 text-[#6b7487]"
                  }`}
                >
                  {isDone && (
                    <svg
                      className="h-3.5 w-3.5 shrink-0"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M16.704 5.29a1 1 0 010 1.42l-7.2 7.2a1 1 0 01-1.415 0l-3.2-3.2a1 1 0 111.414-1.42l2.493 2.494 6.493-6.494a1 1 0 011.415 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                  )}
                  <span>{item.label}</span>
                </div>
              );
            })}
          </nav>
        </div>

        {/* STAGE 1: SEAT SELECTION & CONFIRMATION */}
        {step === "SEATS" && (
          <div className="p-6">
            <div className="grid gap-6 md:grid-cols-12">
              <div className="space-y-5 md:col-span-7">
                <div className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#111827]">
                        Select Seats
                      </p>
                      <p className="text-xs text-[#6b7487] tabular-nums">
                        {event.availableSeats} of {event.totalSeats} seats
                        available
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Decrease tickets"
                        onClick={() =>
                          handleTicketChange(Math.max(1, tickets - 1))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#111827]/15 bg-[#f5f7fa] text-sm font-semibold text-[#111827] hover:bg-[#eceff4]"
                      >
                        -
                      </button>
                      <span className="w-8 text-center text-base font-semibold text-[#111827] tabular-nums">
                        {tickets}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase tickets"
                        onClick={() =>
                          handleTicketChange(
                            Math.min(event.availableSeats, tickets + 1)
                          )
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#111827]/15 bg-[#f5f7fa] text-sm font-semibold text-[#111827] hover:bg-[#eceff4]"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {quickSeatOptions.length > 1 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-[#111827]/10 pt-3">
                      <span className="text-[11px] font-medium text-[#6b7487]">
                        Quick select:
                      </span>
                      {quickSeatOptions.map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => handleTicketChange(qty)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                            tickets === qty
                              ? "border-[#1d4ed8] bg-[#1d4ed8]/10 text-[#1d4ed8]"
                              : "border-[#111827]/12 bg-[#f5f7fa] text-[#4b5565] hover:text-[#111827]"
                          }`}
                        >
                          {qty} {qty === 1 ? "seat" : "seats"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-[#111827]">
                      Promo Code
                    </p>
                    <span className="text-[11px] text-[#6b7487]">
                      Try WELCOME10 or EARLY100
                    </span>
                  </div>

                  {appliedCoupon ? (
                    <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#16a34a]/30 bg-[#ecfdf5] px-3 py-2 text-xs">
                      <span className="font-medium text-[#16a34a]">
                        {appliedCoupon.coupon.code} applied (-
                        {formatCurrency(discountCents)})
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="font-medium text-[#4b5565] hover:text-[#111827]"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="mt-2.5 flex items-center gap-2">
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) =>
                            setCouponInput(e.target.value.toUpperCase())
                          }
                          placeholder="Enter promo code"
                          className="flex-1 rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 font-mono text-xs text-[#111827] placeholder-[#6b7487] focus:border-[#1d4ed8] focus:bg-[#ffffff] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={checkingCoupon || !couponInput.trim()}
                          onClick={handleApplyCoupon}
                          className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#eceff4] disabled:opacity-40"
                        >
                          {checkingCoupon ? "Checking..." : "Apply"}
                        </button>
                      </div>
                      {couponMsg && !couponMsg.ok && (
                        <p className="mt-1.5 text-xs text-[#dc2626]">
                          {couponMsg.text}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Right Column: Order Summary + Confirm Seats CTA */}
              <div className="flex flex-col justify-between rounded-xl border border-[#111827]/10 bg-[#f5f7fa] p-5 md:col-span-5">
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#6b7487]">
                    Booking Summary
                  </p>
                  <div className="space-y-2 border-b border-dashed border-[#111827]/15 pb-3 text-xs tabular-nums">
                    <div className="flex justify-between text-[#4b5565]">
                      <span>
                        {tickets} × General Seat (
                        {formatCurrency(event.priceCents)})
                      </span>
                      <span className="font-medium text-[#111827]">
                        {formatCurrency(subtotalCents)}
                      </span>
                    </div>
                    {discountCents > 0 && (
                      <div className="flex justify-between text-[#16a34a]">
                        <span>Promo ({appliedCoupon?.coupon.code})</span>
                        <span>-{formatCurrency(discountCents)}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between pt-1 tabular-nums">
                    <span className="text-sm font-semibold text-[#111827]">
                      Total Payable
                    </span>
                    <span className="text-xl font-bold text-[#1d4ed8]">
                      {formatCurrency(finalAmountCents)}
                    </span>
                  </div>
                </div>

                <div className="mt-6 space-y-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmSeats}
                    className="w-full rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(29,78,216,0.25)] hover:bg-[#1e40af] disabled:opacity-50"
                  >
                    Confirm Seats & Proceed to Payment →
                  </button>
                  <p className="text-center text-[11px] text-[#6b7487]">
                    Next step: choose QR, UPI ID, or Card
                  </p>
                </div>
              </div>
            </div>

            {error && (
              <p
                className="mt-4 text-xs font-medium text-[#dc2626]"
                role="alert"
              >
                {error}
              </p>
            )}
          </div>
        )}

        {/* STAGE 2: PAYMENT GATEWAY (AFTER CONFIRMING SEATS) */}
        {step === "PAYMENT" && (
          <div className="p-6">
            {/* Confirmed Seats Summary Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#16a34a]/25 bg-[#ecfdf5]/70 px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-[#111827]">
                <span className="inline-flex h-2 w-2 rounded-full bg-[#16a34a]" />
                <span className="font-semibold">
                  Seats Confirmed: {tickets}{" "}
                  {tickets === 1 ? "ticket" : "tickets"}
                </span>
                {appliedCoupon && (
                  <span className="rounded bg-[#ffffff] px-2 py-0.5 font-mono text-[11px] font-medium text-[#16a34a] border border-[#16a34a]/25">
                    {appliedCoupon.coupon.code} (-
                    {formatCurrency(discountCents)})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="text-sm font-bold text-[#1d4ed8]">
                  {formatCurrency(finalAmountCents)}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleEditSeats}
                  className="rounded-md border border-[#111827]/15 bg-[#ffffff] px-2.5 py-1 text-xs font-medium text-[#4b5565] hover:text-[#111827]"
                >
                  ← Edit seats
                </button>
              </div>
            </div>

            {/* Structured 2-Column Payment Selector + Details Panel */}
            <div className="mt-5 grid gap-5 md:grid-cols-12">
              <div className="space-y-2 md:col-span-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7487]">
                  Payment Method
                </p>
                <div className="grid grid-cols-3 gap-2 md:grid-cols-1">
                  {(
                    [
                      {
                        key: "QR_UPI" as const,
                        title: "QR Code",
                        subtitle: "Scan via any UPI app",
                        icon: (
                          <svg
                            className="h-4 w-4 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                          >
                            <rect x="3" y="3" width="7" height="7" rx="1" />
                            <rect x="14" y="3" width="7" height="7" rx="1" />
                            <rect x="3" y="14" width="7" height="7" rx="1" />
                            <path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2" />
                          </svg>
                        ),
                      },
                      {
                        key: "UPI_ID" as const,
                        title: "UPI ID / GPay",
                        subtitle: "Mobile collect pop-up",
                        icon: (
                          <svg
                            className="h-4 w-4 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                          >
                            <rect x="6" y="2" width="12" height="20" rx="2" />
                            <path d="M12 18h.01" />
                          </svg>
                        ),
                      },
                      {
                        key: "CARD" as const,
                        title: "Card Payment",
                        subtitle: "Visa · RuPay · MasterCard",
                        icon: (
                          <svg
                            className="h-4 w-4 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                          >
                            <rect x="2" y="5" width="20" height="14" rx="2" />
                            <path d="M2 10h20" />
                          </svg>
                        ),
                      },
                    ] as const
                  ).map((opt) => {
                    const active = method === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleSelectMethod(opt.key)}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all ${
                          active
                            ? "border-[#1d4ed8] bg-[#1d4ed8]/6 text-[#111827] shadow-[0_1px_2px_rgba(29,78,216,0.12)]"
                            : "border-[#111827]/12 bg-[#ffffff] text-[#4b5565] hover:border-[#111827]/25 hover:text-[#111827]"
                        }`}
                      >
                        <span
                          className={`mt-0.5 ${
                            active ? "text-[#1d4ed8]" : "text-[#6b7487]"
                          }`}
                        >
                          {opt.icon}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold">
                            {opt.title}
                          </span>
                          <span className="mt-0.5 hidden text-[11px] text-[#6b7487] md:block">
                            {opt.subtitle}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-[#111827]/12 bg-[#f5f7fa]/55 p-5 md:col-span-8">
                {method === "QR_UPI" && (
                  <div className="flex flex-col items-center text-center">
                    {qrIntent && qrMatrix ? (
                      <>
                        <div className="rounded-xl border border-[#111827]/12 bg-[#ffffff] p-3 shadow-[0_2px_8px_rgba(17,24,39,0.06)]">
                          <svg
                            width="160"
                            height="160"
                            viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
                            role="img"
                            aria-label={`UPI Payment QR for ${qrIntent.paymentRef}`}
                          >
                            <rect
                              width={qrMatrix.length}
                              height={qrMatrix.length}
                              fill="#ffffff"
                            />
                            {qrMatrix.map((row, r) =>
                              row.map((dark, c) =>
                                dark ? (
                                  <rect
                                    key={`${r}-${c}`}
                                    x={c}
                                    y={r}
                                    width={1}
                                    height={1}
                                    fill="#111827"
                                  />
                                ) : null
                              )
                            )}
                          </svg>
                        </div>
                        <div className="mt-3 flex items-center gap-2 text-xs">
                          <span className="rounded bg-[#ffffff] px-2 py-0.5 font-mono font-medium text-[#1d4ed8] border border-[#1d4ed8]/20">
                            Ref: {qrIntent.paymentRef}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={fetchQrIntent}
                            className="text-xs font-medium text-[#4b5565] underline hover:text-[#111827]"
                          >
                            Refresh QR
                          </button>
                        </div>
                        <p className="mt-1.5 text-xs text-[#4b5565]">
                          Scan{" "}
                          <strong className="text-[#111827]">
                            {formatCurrency(qrIntent.finalAmountCents)}
                          </strong>{" "}
                          with Google Pay, PhonePe, or Paytm, then confirm
                          below.
                        </p>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleConfirmQrPayment}
                          className="mt-4 w-full rounded-lg bg-[#16a34a] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#15803d] disabled:opacity-50"
                        >
                          {busy
                            ? "Verifying Payment..."
                            : "I Have Paid — Confirm Seats"}
                        </button>
                      </>
                    ) : (
                      <div className="w-full space-y-3 py-6">
                        <p className="text-xs text-[#4b5565]">
                          {busy
                            ? "Generating encrypted UPI QR code..."
                            : "Generate a dynamic UPI QR code for this booking."}
                        </p>
                        {!busy && (
                          <button
                            type="button"
                            onClick={fetchQrIntent}
                            className="rounded-lg bg-[#1d4ed8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1e40af]"
                          >
                            Generate Payment QR
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {method === "UPI_ID" && (
                  <div className="space-y-4">
                    {!upiPopupIntent ? (
                      <>
                        <div>
                          <label className="block text-xs font-semibold text-[#111827]">
                            Enter UPI ID
                            <input
                              type="text"
                              value={upiId}
                              onChange={(e) => setUpiId(e.target.value)}
                              placeholder="name@okaxis"
                              className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#6b7487] focus:border-[#1d4ed8] focus:outline-none"
                            />
                          </label>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {["@okaxis", "@oksbi", "@paytm", "@ybl"].map(
                              (handle) => (
                                <button
                                  key={handle}
                                  type="button"
                                  onClick={() =>
                                    setUpiId((prev) => {
                                      const base =
                                        prev.split("@")[0].trim() || "user";
                                      return `${base}${handle}`;
                                    })
                                  }
                                  className="rounded-md border border-[#111827]/12 bg-[#ffffff] px-2 py-0.5 font-mono text-[11px] text-[#4b5565] hover:border-[#1d4ed8]/40 hover:text-[#1d4ed8]"
                                >
                                  {handle}
                                </button>
                              )
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy || !upiId.trim()}
                          onClick={handleSendUpiCollect}
                          className="w-full rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1e40af] disabled:opacity-50"
                        >
                          {busy
                            ? "Sending Request..."
                            : `Send Payment Request (${formatCurrency(finalAmountCents)})`}
                        </button>
                      </>
                    ) : (
                      <div className="rounded-xl border border-[#1d4ed8]/30 bg-[#ffffff] p-4 shadow-[0_2px_10px_rgba(29,78,216,0.10)] space-y-3">
                        <div className="flex items-center justify-between border-b border-[#111827]/8 pb-2 text-xs">
                          <span className="font-semibold text-[#1d4ed8]">
                            Mobile UPI Collect Pop-up
                          </span>
                          <span className="font-mono text-[#6b7487]">
                            {upiPopupIntent.paymentRef}
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed text-[#111827]">
                          <strong>Eventora Box Office</strong> requests{" "}
                          <strong className="text-[#1d4ed8]">
                            {formatCurrency(upiPopupIntent.finalAmountCents)}
                          </strong>{" "}
                          on your phone for UPI ID{" "}
                          <span className="rounded bg-[#f5f7fa] px-1.5 py-0.5 font-mono text-xs">
                            {upiPopupIntent.upiId}
                          </span>
                          .
                        </p>
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setUpiPopupIntent(null)}
                            className="flex-1 rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-xs font-medium text-[#4b5565] hover:text-[#111827]"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleApproveUpiCollect}
                            className="flex-1 rounded-lg bg-[#16a34a] px-3 py-2 text-xs font-medium text-white hover:bg-[#15803d] disabled:opacity-50"
                          >
                            {busy ? "Authorizing..." : "Approve & Pay"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {method === "CARD" && (
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#111827]">
                        Debit / Credit Card
                      </span>
                      <div className="flex gap-1.5 font-mono text-[10px]">
                        {(["VISA", "RUPAY", "MASTERCARD"] as const).map(
                          (brand) => (
                            <span
                              key={brand}
                              className={`rounded border px-2 py-0.5 transition-colors ${
                                detectedBrand === brand
                                  ? "border-[#1d4ed8] bg-[#1d4ed8]/10 font-semibold text-[#1d4ed8]"
                                  : "border-[#111827]/12 bg-[#ffffff] text-[#6b7487]"
                              }`}
                            >
                              {brand}
                            </span>
                          )
                        )}
                      </div>
                    </div>

                    <label className="block text-xs font-medium text-[#4b5565]">
                      Cardholder Name
                      <input
                        type="text"
                        value={holderName}
                        onChange={(e) => setHolderName(e.target.value)}
                        placeholder="Name on card"
                        className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-2 text-sm text-[#111827] focus:border-[#1d4ed8] focus:outline-none"
                      />
                    </label>

                    <label className="block text-xs font-medium text-[#4b5565]">
                      Card Number
                      <div className="relative mt-1">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={cardNumber}
                          onChange={(e) =>
                            setCardNumber(formatCardInput(e.target.value))
                          }
                          placeholder="4111 1111 1111 1111"
                          className="w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-2 pr-24 font-mono text-sm text-[#111827] focus:border-[#1d4ed8] focus:outline-none"
                        />
                        {detectedBrand && (
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded bg-[#1d4ed8]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1d4ed8]">
                            {detectedBrand}
                          </span>
                        )}
                      </div>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-xs font-medium text-[#4b5565]">
                        Expiry (MM/YY)
                        <input
                          type="text"
                          value={expiry}
                          onChange={(e) =>
                            setExpiry(formatExpiryInput(e.target.value))
                          }
                          placeholder="12/29"
                          maxLength={5}
                          className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-2 font-mono text-sm text-[#111827] focus:border-[#1d4ed8] focus:outline-none"
                        />
                      </label>
                      <label className="block text-xs font-medium text-[#4b5565]">
                        CVV
                        <input
                          type="password"
                          inputMode="numeric"
                          value={cvv}
                          onChange={(e) =>
                            setCvv(
                              e.target.value.replace(/\D/g, "").slice(0, 4)
                            )
                          }
                          placeholder="123"
                          maxLength={4}
                          className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-2 font-mono text-sm text-[#111827] focus:border-[#1d4ed8] focus:outline-none"
                        />
                      </label>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handlePayWithCard}
                      className="mt-1 w-full rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1e40af] disabled:opacity-50"
                    >
                      {busy
                        ? "Processing Card..."
                        : `Pay ${formatCurrency(finalAmountCents)} & Confirm Seats`}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {error && (
              <p
                className="mt-4 text-xs font-medium text-[#dc2626]"
                role="alert"
              >
                {error}
              </p>
            )}
          </div>
        )}

        {/* STAGE 3: CONFIRMED RECEIPT & DIGITAL PASS */}
        {step === "CONFIRMED" && confirmedBooking && (
          <div className="p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#ecfdf5] text-[#16a34a]">
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <h4 className="mt-3 font-display text-xl text-[#111827]">
              Payment Verified & Seats Confirmed
            </h4>
            <p className="mt-1 text-xs text-[#4b5565]">
              Your digital pass has been issued and added to My Bookings.
            </p>

            <dl className="mx-auto mt-5 max-w-md space-y-2 rounded-xl border border-[#111827]/10 bg-[#f5f7fa] p-4 text-left text-xs tabular-nums">
              <div className="flex justify-between">
                <dt className="text-[#6b7487]">Pass Reference</dt>
                <dd className="font-mono font-semibold text-[#1d4ed8]">
                  {confirmedBooking.referenceCode ??
                    `TKT-${String(confirmedBooking.id).padStart(6, "0")}`}
                </dd>
              </div>
              {confirmedBooking.paymentRef && (
                <div className="flex justify-between">
                  <dt className="text-[#6b7487]">Payment Ref</dt>
                  <dd className="font-mono text-[#111827]">
                    {confirmedBooking.paymentRef}
                  </dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[#6b7487]">Payment Method</dt>
                <dd className="font-medium text-[#111827]">
                  {confirmedBooking.paymentBrand ||
                    confirmedBooking.paymentMethod ||
                    "CONFIRMED"}
                  {confirmedBooking.cardLast4
                    ? ` •••• ${confirmedBooking.cardLast4}`
                    : ""}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6b7487]">Seats Reserved</dt>
                <dd className="font-medium text-[#111827]">
                  {confirmedBooking.seats} × {event.title}
                </dd>
              </div>
              <div className="flex justify-between border-t border-dashed border-[#111827]/15 pt-2 text-sm font-semibold">
                <dt className="text-[#111827]">Total Paid</dt>
                <dd className="text-[#16a34a]">
                  {formatCurrency(confirmedBooking.totalPriceCents)}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-4 py-2 text-xs font-medium text-[#4b5565] hover:text-[#111827]"
              >
                Back to Events
              </button>
              {onViewBookings && (
                <button
                  type="button"
                  onClick={onViewBookings}
                  className="rounded-lg bg-[#1d4ed8] px-5 py-2 text-xs font-medium text-white hover:bg-[#1e40af]"
                >
                  View My Bookings & Admit Pass →
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
