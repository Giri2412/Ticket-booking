import { useState } from "react";
import { formatCurrency } from "../api";
import type { BookingItem } from "../types";

interface MyBookingsProps {
  bookings: BookingItem[];
  onCancel: (bookingId: number) => Promise<void>;
}

export function MyBookings({ bookings, onCancel }: MyBookingsProps) {
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [ticketBooking, setTicketBooking] = useState<BookingItem | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "CONFIRMED" | "CANCELLED"
  >("ALL");

  async function handleCancel(id: number) {
    setCancellingId(id);
    try {
      await onCancel(id);
      setConfirmCancelId(null);
    } finally {
      setCancellingId(null);
    }
  }

  const confirmedBookings = bookings.filter((b) => b.status === "CONFIRMED");
  const totalTickets = confirmedBookings.reduce((sum, b) => sum + b.seats, 0);
  const totalSpendCents = confirmedBookings.reduce(
    (sum, b) => sum + b.totalPriceCents,
    0
  );

  const visibleBookings =
    statusFilter === "ALL"
      ? bookings
      : bookings.filter((b) => b.status === statusFilter);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-normal tracking-tight text-[#111827]">
            My Bookings
          </h2>
          <p className="mt-1 text-sm text-[#4b5565] tabular-nums">
            {confirmedBookings.length} confirmed reservation(s) · {totalTickets}{" "}
            active ticket(s) · {formatCurrency(totalSpendCents)} total
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#111827]/10 bg-[#eceff4] p-1 text-xs">
          {(["ALL", "CONFIRMED", "CANCELLED"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-md px-3 py-1 font-medium transition-colors duration-150 ${
                statusFilter === status
                  ? "bg-[#ffffff] text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.08)]"
                  : "text-[#4b5565] hover:text-[#111827]"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {visibleBookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#111827]/15 bg-[#ffffff] p-10 text-center text-sm text-[#4b5565]">
          No bookings match the selected filter
        </div>
      ) : (
        <div className="space-y-3">
          {visibleBookings.map((booking) => {
            const isConfirmed = booking.status === "CONFIRMED";
            const eventStarted =
              new Date(booking.event.date).getTime() <= Date.now();
            const canCancel = isConfirmed && !eventStarted;
            const refCode =
              booking.referenceCode ||
              `TKT-${String(booking.id).padStart(6, "0")}`;

            return (
              <article
                key={booking.id}
                className="flex flex-col gap-4 rounded-xl border border-[#111827]/10 bg-[#ffffff] p-5 shadow-[0_1px_2px_rgba(17,24,39,0.04)] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-semibold text-[#111827]">
                      {booking.event.title}
                    </h3>
                    <span className="rounded bg-[#eceff4] px-2 py-0.5 font-mono text-[11px] font-medium text-[#4b5565]">
                      {refCode}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                        isConfirmed
                          ? "bg-[#ecfdf5] text-[#16a34a]"
                          : "bg-[#eceff4] text-[#6b7487]"
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#4b5565] tabular-nums">
                    {booking.event.code} · {booking.event.venue} ·{" "}
                    {new Date(booking.event.date).toLocaleString()}
                  </p>
                  <p className="text-sm text-[#4b5565] tabular-nums">
                    {booking.seats} ticket{booking.seats > 1 ? "s" : ""} · Total{" "}
                    <span className="font-semibold text-[#111827]">
                      {formatCurrency(booking.totalPriceCents)}
                    </span>
                    {booking.paymentBrand && (
                      <span className="ml-2 rounded bg-[#eceff4] px-1.5 py-0.5 font-mono text-[10px] text-[#4b5565]">
                        {booking.paymentBrand}
                        {booking.cardLast4 ? ` •••• ${booking.cardLast4}` : ""}
                      </span>
                    )}
                  </p>
                </div>

                {isConfirmed && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTicketBooking(booking)}
                      className="rounded-lg bg-[#111827] px-3.5 py-2 text-xs font-medium text-[#ffffff] transition-colors duration-150 hover:bg-[#1f2937]"
                    >
                      View Ticket Pass
                    </button>

                    {canCancel &&
                      (confirmCancelId === booking.id ? (
                        <>
                          <button
                            type="button"
                            disabled={cancellingId === booking.id}
                            onClick={() => handleCancel(booking.id)}
                            className="rounded-lg bg-[#dc2626] px-3 py-2 text-xs font-medium text-white hover:bg-[#991b1b] disabled:opacity-50"
                          >
                            {cancellingId === booking.id
                              ? "Cancelling..."
                              : "Confirm Cancel"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-2 text-xs font-medium text-[#4b5565]"
                          >
                            Keep
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(booking.id)}
                          className="rounded-lg border border-[#dc2626]/30 bg-[#fef2f2]/60 px-3.5 py-2 text-xs font-medium text-[#dc2626] transition-colors duration-150 hover:bg-[#fef2f2]"
                        >
                          Cancel
                        </button>
                      ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {ticketBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ticket-pass-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#111827]/15 bg-[#ffffff] shadow-[0_12px_32px_rgba(17,24,39,0.18)]">
            <div className="border-b border-dashed border-[#111827]/20 bg-[#f5f7fa] px-6 py-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#1d4ed8]">
                    Admit Pass · {ticketBooking.event.code}
                  </p>
                  <h3
                    id="ticket-pass-title"
                    className="mt-1 font-display text-xl text-[#111827]"
                  >
                    {ticketBooking.event.title}
                  </h3>
                </div>
                <span className="rounded-md border border-[#1d4ed8]/30 bg-[#ffffff] px-2.5 py-1 font-mono text-xs font-semibold text-[#1d4ed8]">
                  {ticketBooking.referenceCode ||
                    `TKT-${String(ticketBooking.id).padStart(6, "0")}`}
                </span>
              </div>
            </div>

            <div className="p-6">
              <dl className="space-y-3 text-xs tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-[#6b7487]">Venue</dt>
                  <dd className="font-medium text-[#111827]">
                    {ticketBooking.event.venue}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6b7487]">Date & Time</dt>
                  <dd className="font-medium text-[#111827]">
                    {new Date(ticketBooking.event.date).toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6b7487]">Admit</dt>
                  <dd className="font-medium text-[#111827]">
                    {ticketBooking.seats} Ticket(s)
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6b7487]">Total Paid</dt>
                  <dd className="font-semibold text-[#111827]">
                    {formatCurrency(ticketBooking.totalPriceCents)}
                  </dd>
                </div>
                {ticketBooking.paymentBrand && (
                  <div className="flex justify-between">
                    <dt className="text-[#6b7487]">Payment</dt>
                    <dd className="font-mono text-[#111827]">
                      {ticketBooking.paymentBrand}
                      {ticketBooking.cardLast4
                        ? ` •••• ${ticketBooking.cardLast4}`
                        : ""}
                      {ticketBooking.paymentRef
                        ? ` (${ticketBooking.paymentRef})`
                        : ""}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-[#6b7487]">Status</dt>
                  <dd className="font-semibold text-[#16a34a]">
                    {ticketBooking.status}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 flex justify-end gap-3 border-t border-[#111827]/10 pt-4 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-4 py-2 text-xs font-medium text-[#111827] hover:bg-[#eceff4]"
                >
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setTicketBooking(null)}
                  className="rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-[#ffffff] hover:bg-[#1f2937]"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
