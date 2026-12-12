import { useState } from "react";
import { formatCurrency } from "../api";
import type { EventItem } from "../types";

interface EventListProps {
  events: EventItem[];
  search: string;
  onSearchChange: (value: string) => void;
  isAuthenticated: boolean;
  onBook: (eventId: number, seats: number) => Promise<void>;
}

export function EventList({
  events,
  search,
  onSearchChange,
  isAuthenticated,
  onBook,
}: EventListProps) {
  const [seatInputs, setSeatInputs] = useState<Record<number, number>>({});
  const [bookingId, setBookingId] = useState<number | null>(null);

  async function handleBook(eventId: number) {
    const seats = seatInputs[eventId] ?? 1;
    setBookingId(eventId);
    try {
      await onBook(eventId, seats);
    } finally {
      setBookingId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">Upcoming Events</h2>
          <p className="text-sm text-slate-400">
            Live seat availability updated transactionally on every booking.
          </p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search title or venue..."
          className="w-full sm:w-72 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      {events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
          No events match your current search.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => {
            const seats = seatInputs[event.id] ?? 1;
            const soldOut = event.availableSeats <= 0;
            const busy = bookingId === event.id;

            return (
              <article
                key={event.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900 p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-semibold text-white">
                      {event.title}
                    </h3>
                    <span className="shrink-0 rounded-md bg-slate-800 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                      {formatCurrency(event.priceCents)}
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-slate-400">
                    {event.description || "No description provided."}
                  </p>

                  <dl className="mt-4 space-y-1.5 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Venue</dt>
                      <dd className="font-medium">{event.venue}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Date</dt>
                      <dd className="font-medium">
                        {new Date(event.date).toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Availability</dt>
                      <dd
                        className={
                          soldOut
                            ? "font-semibold text-rose-400"
                            : "font-semibold text-emerald-400"
                        }
                      >
                        {event.availableSeats} / {event.totalSeats} seats
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 flex items-center gap-2 border-t border-slate-800 pt-4">
                  <label className="sr-only" htmlFor={`seats-${event.id}`}>
                    Seats for {event.title}
                  </label>
                  <input
                    id={`seats-${event.id}`}
                    type="number"
                    min={1}
                    max={Math.max(1, event.availableSeats)}
                    disabled={soldOut || !isAuthenticated}
                    value={seats}
                    onChange={(e) =>
                      setSeatInputs((prev) => ({
                        ...prev,
                        [event.id]: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={soldOut || !isAuthenticated || busy}
                    onClick={() => handleBook(event.id)}
                    className="flex-1 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    {soldOut
                      ? "Sold Out"
                      : !isAuthenticated
                        ? "Sign in to Book"
                        : busy
                          ? "Booking..."
                          : `Book (${formatCurrency(seats * event.priceCents)})`}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
