import { useMemo, useState } from "react";
import { api, formatCurrency } from "../api";
import type {
  CardBrand,
  CouponValidation,
  EventItem,
  PaymentIntent,
  PaymentMethod,
} from "../types";
import { encodeQrMatrix } from "../utils/qrMatrix";

interface PaymentModalProps {
  token: string;
  event: EventItem;
  onClose: () => void;
  onSuccess: (tickets: number) => Promise<void>;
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

export function PaymentModal({
  token,
  event,
  onClose,
  onSuccess,
}: PaymentModalProps) {
  const [tickets, setTickets] = useState(1);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidation | null>(
    null
  );
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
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
      setCouponMsg(
        `Applied ${res.coupon.code} (-${formatCurrency(res.discountCents)})`
      );
      setQrIntent(null);
      setUpiPopupIntent(null);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponMsg(err instanceof Error ? err.message : "Invalid coupon");
    } finally {
      setCheckingCoupon(false);
    }
  }

  function handleTicketChange(next: number) {
    setTickets(next);
    setQrIntent(null);
    setUpiPopupIntent(null);
  }

  async function handleGenerateQr() {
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

  async function handleConfirmQrPayment() {
    if (!qrIntent) return;
    setBusy(true);
    setError(null);
    try {
      await api.bookEvent(token, event.id, {
        tickets,
        intentToken: qrIntent.intentToken,
      });
      await onSuccess(tickets);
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
      await api.bookEvent(token, event.id, {
        tickets,
        intentToken: upiPopupIntent.intentToken,
        upiId: upiPopupIntent.upiId,
      });
      await onSuccess(tickets);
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
      await api.bookEvent(token, event.id, {
        tickets,
        intentToken: intentRes.intent.intentToken,
        card: {
          holderName,
          number: cleanDigits,
          expiry,
          cvv,
        },
      });
      await onSuccess(tickets);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Card payment failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#111827]/50 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#111827]/12 bg-[#ffffff] p-6 shadow-[0_12px_32px_rgba(17,24,39,0.20)]">
        <div className="flex items-start justify-between gap-4 border-b border-[#111827]/10 pb-4">
          <div>
            <p className="text-xs font-medium text-[#1d4ed8]">
              Secure Checkout · {event.code}
            </p>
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
            className="rounded-md px-2 py-1 text-xs font-medium text-[#4b5565] hover:bg-[#eceff4] hover:text-[#111827]"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-3 rounded-xl border border-[#111827]/10 bg-[#f5f7fa] p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#4b5565]">Tickets</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease tickets"
                onClick={() => handleTicketChange(Math.max(1, tickets - 1))}
                className="h-7 w-7 rounded-md border border-[#111827]/15 bg-[#ffffff] text-[#111827] hover:bg-[#eceff4]"
              >
                -
              </button>
              <span className="w-8 text-center font-semibold text-[#111827] tabular-nums">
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
                className="h-7 w-7 rounded-md border border-[#111827]/15 bg-[#ffffff] text-[#111827] hover:bg-[#eceff4]"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              placeholder="Promo code (e.g. WELCOME10, EARLY5)"
              className="flex-1 rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 font-mono text-xs text-[#111827] placeholder-[#6b7487]"
            />
            <button
              type="button"
              disabled={checkingCoupon || !couponInput.trim()}
              onClick={handleApplyCoupon}
              className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#eceff4] disabled:opacity-40"
            >
              {checkingCoupon ? "Checking..." : "Apply"}
            </button>
          </div>
          {couponMsg && (
            <p
              className={`text-xs ${
                appliedCoupon ? "text-[#16a34a]" : "text-[#dc2626]"
              }`}
            >
              {couponMsg}
            </p>
          )}

          <div className="space-y-1 border-t border-dashed border-[#111827]/15 pt-2.5 text-xs tabular-nums">
            <div className="flex justify-between text-[#4b5565]">
              <span>
                Subtotal ({tickets} × {formatCurrency(event.priceCents)})
              </span>
              <span>{formatCurrency(subtotalCents)}</span>
            </div>
            {discountCents > 0 && (
              <div className="flex justify-between text-[#16a34a]">
                <span>Coupon ({appliedCoupon?.coupon.code})</span>
                <span>-{formatCurrency(discountCents)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 text-sm font-semibold text-[#111827]">
              <span>Total due</span>
              <span className="text-[#1d4ed8]">
                {formatCurrency(finalAmountCents)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-[#4b5565]">
            Select payment method
          </p>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#111827]/10 bg-[#eceff4] p-1 text-xs">
            {(
              [
                ["QR_UPI", "QR Code"],
                ["UPI_ID", "UPI ID / GPay"],
                ["CARD", "Visa · RuPay · MC"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setMethod(key);
                  setError(null);
                }}
                className={`rounded-lg px-2 py-2 font-medium transition-colors duration-150 ${
                  method === key
                    ? "bg-[#ffffff] text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.08)]"
                    : "text-[#4b5565] hover:text-[#111827]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-[#111827]/10 bg-[#ffffff] p-4">
          {method === "QR_UPI" && (
            <div className="space-y-3 text-center">
              {!qrIntent ? (
                <>
                  <p className="text-xs text-[#4b5565]">
                    Generate a scannable UPI QR code to pay{" "}
                    <span className="font-semibold text-[#111827]">
                      {formatCurrency(finalAmountCents)}
                    </span>{" "}
                    from your phone (GPay, PhonePe, Paytm).
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGenerateQr}
                    className="w-full rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1e40af] disabled:opacity-50"
                  >
                    {busy ? "Generating QR..." : "Generate Payment QR"}
                  </button>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="mx-auto inline-block rounded-xl border border-[#111827]/12 bg-white p-3">
                    {qrMatrix && (
                      <svg
                        width="164"
                        height="164"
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
                    )}
                  </div>
                  <div className="space-y-1 text-xs">
                    <p className="font-mono text-[#1d4ed8]">
                      Ref: {qrIntent.paymentRef} ·{" "}
                      {formatCurrency(qrIntent.finalAmountCents)}
                    </p>
                    <p className="text-[#4b5565]">
                      Scan with GPay, PhonePe, or Paytm, then confirm below.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmQrPayment}
                    className="w-full rounded-lg bg-[#16a34a] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#15803d] disabled:opacity-50"
                  >
                    {busy ? "Confirming..." : "I Have Paid — Confirm Seats"}
                  </button>
                </div>
              )}
            </div>
          )}

          {method === "UPI_ID" && (
            <div className="space-y-3">
              {!upiPopupIntent ? (
                <>
                  <label className="block text-xs font-medium text-[#4b5565]">
                    Enter your UPI ID (GPay / PhonePe / Paytm)
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
                    />
                  </label>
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
                <div className="rounded-xl border border-[#1d4ed8]/30 bg-[#f5f7fa] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1d4ed8]">
                      Mobile UPI Collect Pop-up
                    </span>
                    <span className="font-mono text-[#6b7487]">
                      {upiPopupIntent.paymentRef}
                    </span>
                  </div>
                  <p className="text-sm text-[#111827]">
                    <strong>Eventora Box Office</strong> has requested{" "}
                    <strong className="text-[#1d4ed8]">
                      {formatCurrency(upiPopupIntent.finalAmountCents)}
                    </strong>{" "}
                    on your UPI app for{" "}
                    <span className="font-mono text-xs">
                      {upiPopupIntent.upiId}
                    </span>
                    .
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setUpiPopupIntent(null)}
                      className="flex-1 rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-2 text-xs font-medium text-[#4b5565]"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleApproveUpiCollect}
                      className="flex-1 rounded-lg bg-[#16a34a] px-3 py-2 text-xs font-medium text-white hover:bg-[#15803d] disabled:opacity-50"
                    >
                      {busy ? "Verifying..." : "Approve & Pay"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {method === "CARD" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#4b5565]">
                  Supported Card Networks
                </span>
                <div className="flex gap-1.5 font-mono text-[11px]">
                  {(["VISA", "RUPAY", "MASTERCARD"] as const).map((brand) => (
                    <span
                      key={brand}
                      className={`rounded px-2 py-0.5 border ${
                        detectedBrand === brand
                          ? "border-[#1d4ed8] bg-[#1d4ed8]/10 font-semibold text-[#1d4ed8]"
                          : "border-[#111827]/10 bg-[#f5f7fa] text-[#6b7487]"
                      }`}
                    >
                      {brand}
                    </span>
                  ))}
                </div>
              </div>

              <label className="block text-xs font-medium text-[#4b5565]">
                Cardholder Name
                <input
                  type="text"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  placeholder="Name on card"
                  className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
                />
              </label>

              <label className="block text-xs font-medium text-[#4b5565]">
                Card Number
                <input
                  type="text"
                  inputMode="numeric"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                  placeholder="4111 •••• •••• 1111 (Visa / RuPay / Mastercard)"
                  className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 font-mono text-sm text-[#111827]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-[#4b5565]">
                  Expiry (MM/YY)
                  <input
                    type="text"
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value)}
                    placeholder="12/29"
                    maxLength={5}
                    className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 font-mono text-sm text-[#111827]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#4b5565]">
                  CVV
                  <input
                    type="password"
                    inputMode="numeric"
                    value={cvv}
                    onChange={(e) =>
                      setCvv(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="123"
                    maxLength={4}
                    className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 font-mono text-sm text-[#111827]"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handlePayWithCard}
                className="w-full rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1e40af] disabled:opacity-50"
              >
                {busy
                  ? "Processing Card..."
                  : `Pay ${formatCurrency(finalAmountCents)} & Confirm Seats`}
              </button>
            </div>
          )}
        </div>

        {error && (
          <p className="mt-3 text-xs font-medium text-[#dc2626]" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
