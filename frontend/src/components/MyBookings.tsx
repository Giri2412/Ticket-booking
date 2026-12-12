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

  async function handleCancel(id: number) {
    setCancellingId(id);
    try {
      await onCancel(id);
      setConfirmCancelId(null);
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-normal tracking-tight text-[#1f1b16]">
          My Bookings
        </h2>
        <p className="mt-1 text-sm text-[#5e554a]">
          View your digital ticket passes or cancel confirmed reservations
        </p>
      </div>

      {bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#1f1b16]/15 bg-[#fdfbf7] p-10 text-center text-sm text-[#5e554a]">
          You have not booked any tickets yet
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((booking) => {
            const isConfirmed = booking.status === "CONFIRMED";
            const refCode =
              booking.referenceCode ||
              `TKT-${String(booking.id).padStart(6, "0")}`;

            return (
              <article
                key={booking.id}
                className="flex flex-col gap-4 rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] p-5 shadow-[0_1px_2px_rgba(31,27,22,0.04)] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-semibold text-[#1f1b16]">
                      {booking.event.title}
                    </h3>
                    <span className="rounded bg-[#efe9df] px-2 py-0.5 font-mono text-[11px] font-medium text-[#5e554a]">
                      {refCode}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                        isConfirmed
                          ? "bg-[#eaf5ee] text-[#15803d]"
                          : "bg-[#efe9df] text-[#7b7266]"
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#5e554a] tabular-nums">
                    {booking.event.venue} ·{" "}
                    {new Date(booking.event.date).toLocaleString()}
                  </p>
                  <p className="text-sm text-[#5e554a] tabular-nums">
                    {booking.seats} seat{booking.seats > 1 ? "s" : ""} · Total{" "}
                    <span className="font-semibold text-[#1f1b16]">
                      {formatCurrency(booking.totalPriceCents)}
                    </span>
                  </p>
                </div>

                {isConfirmed && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTicketBooking(booking)}
                      className="rounded-lg bg-[#1f1b16] px-3.5 py-2 text-xs font-medium text-[#fdfbf7] transition-colors duration-150 hover:bg-[#352f28]"
                    >
                      View Ticket Pass
                    </button>

                    {confirmCancelId === booking.id ? (
                      <>
                        <button
                          type="button"
                          disabled={cancellingId === booking.id}
                          onClick={() => handleCancel(booking.id)}
                          className="rounded-lg bg-[#b91c1c] px-3 py-2 text-xs font-medium text-white hover:bg-[#991b1b] disabled:opacity-50"
                        >
                          {cancellingId === booking.id
                            ? "Cancelling..."
                            : "Confirm Cancel"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="rounded-lg border border-[#1f1b16]/15 bg-[#fdfbf7] px-3 py-2 text-xs font-medium text-[#5e554a]"
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(booking.id)}
                        className="rounded-lg border border-[#b91c1c]/30 bg-[#fbeeed]/60 px-3.5 py-2 text-xs font-medium text-[#b91c1c] transition-colors duration-150 hover:bg-[#fbeeed]"
                      >
                        Cancel Booking
                      </button>
                    )}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f1b16]/45 p-4"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#1f1b16]/15 bg-[#fdfbf7] shadow-[0_12px_32px_rgba(31,27,22,0.18)]">
            <div className="border-b border-dashed border-[#1f1b16]/20 bg-[#f7f4ee] px-6 py-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#b84a27]">
                    Admit Pass · Box Office
                  </p>
                  <h3
                    id="ticket-pass-title"
                    className="mt-1 font-display text-xl text-[#1f1b16]"
                  >
                    {ticketBooking.event.title}
                  </h3>
                </div>
                <span className="rounded-md border border-[#b84a27]/30 bg-[#fdfbf7] px-2.5 py-1 font-mono text-xs font-semibold text-[#b84a27]">
                  {ticketBooking.referenceCode ||
                    `TKT-${String(ticketBooking.id).padStart(6, "0")}`}
                </span>
              </div>
            </div>

            <div className="p-6">
              <dl className="space-y-3 text-xs tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-[#7b7266]">Venue</dt>
                  <dd className="font-medium text-[#1f1b16]">
                    {ticketBooking.event.venue}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7b7266]">Date & Time</dt>
                  <dd className="font-medium text-[#1f1b16]">
                    {new Date(ticketBooking.event.date).toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7b7266]">Admit</dt>
                  <dd className="font-medium text-[#1f1b16]">
                    {ticketBooking.seats} Seat(s)
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7b7266]">Total Paid</dt>
                  <dd className="font-semibold text-[#1f1b16]">
                    {formatCurrency(ticketBooking.totalPriceCents)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7b7266]">Status</dt>
                  <dd className="font-semibold text-[#15803d]">
                    {ticketBooking.status}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 flex justify-end gap-3 border-t border-[#1f1b16]/10 pt-4 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg border border-[#1f1b16]/15 bg-[#fdfbf7] px-4 py-2 text-xs font-medium text-[#1f1b16] hover:bg-[#efe9df]"
                >
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setTicketBooking(null)}
                  className="rounded-lg bg-[#1f1b16] px-4 py-2 text-xs font-medium text-[#fdfbf7] hover:bg-[#352f28]"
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
