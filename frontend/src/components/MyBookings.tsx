import { useState } from "react";
import { formatCurrency } from "../api";
import type { BookingItem } from "../types";

interface MyBookingsProps {
  bookings: BookingItem[];
  onCancel: (bookingId: number) => Promise<void>;
}

export function MyBookings({ bookings, onCancel }: MyBookingsProps) {
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  async function handleCancel(id: number) {
    setCancellingId(id);
    try {
      await onCancel(id);
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-white">My Bookings</h2>
        <p className="text-sm text-slate-400">
          Review your reservations or cancel confirmed tickets to release seats.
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
            return (
              <article
                key={booking.id}
                className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-semibold text-white">
                      {booking.event.title}
                    </h3>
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
                  <button
                    type="button"
                    disabled={cancellingId === booking.id}
                    onClick={() => handleCancel(booking.id)}
                    className="rounded-lg border border-rose-500/40 px-3.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/10 disabled:opacity-50"
                  >
                    {cancellingId === booking.id
                      ? "Cancelling..."
                      : "Cancel Booking"}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
