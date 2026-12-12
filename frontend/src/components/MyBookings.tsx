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
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-white">My Bookings</h2>
        <p className="text-sm text-slate-400">
          View your digital ticket passes or cancel confirmed reservations.
        </p>
      </div>

      {bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
          You have not booked any tickets yet.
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
                className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-semibold text-white">
                      {booking.event.title}
                    </h3>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                      {refCode}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        isConfirmed
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    {booking.event.venue} ·{" "}
                    {new Date(booking.event.date).toLocaleString()}
                  </p>
                  <p className="text-sm text-slate-300">
                    {booking.seats} seat{booking.seats > 1 ? "s" : ""} · Total{" "}
                    <span className="font-semibold text-white">
                      {formatCurrency(booking.totalPriceCents)}
                    </span>
                  </p>
                </div>

                {isConfirmed && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTicketBooking(booking)}
                      className="rounded-lg border border-emerald-500/40 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/10"
                    >
                      View Ticket Pass
                    </button>

                    {confirmCancelId === booking.id ? (
                      <>
                        <button
                          type="button"
                          disabled={cancellingId === booking.id}
                          onClick={() => handleCancel(booking.id)}
                          className="rounded-lg bg-rose-500 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                        >
                          {cancellingId === booking.id
                            ? "Cancelling..."
                            : "Confirm Cancel"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300"
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(booking.id)}
                        className="rounded-lg border border-rose-500/40 px-3.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/10"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-emerald-400">
                  Digital Ticket Pass
                </p>
                <h3
                  id="ticket-pass-title"
                  className="mt-1 text-lg font-semibold text-white"
                >
                  {ticketBooking.event.title}
                </h3>
              </div>
              <span className="rounded-md bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-300">
                {ticketBooking.referenceCode ||
                  `TKT-${String(ticketBooking.id).padStart(6, "0")}`}
              </span>
            </div>

            <dl className="mt-5 space-y-2.5 rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Venue</dt>
                <dd className="font-medium text-slate-200">
                  {ticketBooking.event.venue}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Date & Time</dt>
                <dd className="font-medium text-slate-200">
                  {new Date(ticketBooking.event.date).toLocaleString()}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Admit</dt>
                <dd className="font-medium text-slate-200">
                  {ticketBooking.seats} Seat(s)
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Total Paid</dt>
                <dd className="font-semibold text-emerald-400">
                  {formatCurrency(ticketBooking.totalPriceCents)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd className="font-semibold text-emerald-400">
                  {ticketBooking.status}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex justify-end gap-3 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setTicketBooking(null)}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
