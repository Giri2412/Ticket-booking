import { useState, type FormEvent } from "react";
import { formatCurrency } from "../api";
import type { BookingItem, EventItem } from "../types";

interface AdminPanelProps {
  events: EventItem[];
  allBookings: BookingItem[];
  onCreateEvent: (payload: {
    title: string;
    description: string;
    venue: string;
    date: string;
    totalSeats: number;
    priceCents: number;
  }) => Promise<void>;
  onDeleteEvent: (id: number) => Promise<void>;
}

export function AdminPanel({
  events,
  allBookings,
  onCreateEvent,
  onDeleteEvent,
}: AdminPanelProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [venue, setVenue] = useState("");
  const [date, setDate] = useState("");
  const [totalSeats, setTotalSeats] = useState(50);
  const [priceDollars, setPriceDollars] = useState("25.00");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const priceCents = Math.round(Number(priceDollars) * 100);
      await onCreateEvent({
        title,
        description,
        venue,
        date: new Date(date).toISOString(),
        totalSeats,
        priceCents,
      });
      setTitle("");
      setDescription("");
      setVenue("");
      setDate("");
      setTotalSeats(50);
      setPriceDollars("25.00");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-8">
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
        <h2 className="text-lg font-semibold text-white">Create New Event</h2>
        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-xs text-slate-300">
            Title
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Summer Jazz Festival"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Venue
            <input
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Harbor Amphitheater"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-xs text-slate-300 sm:col-span-2">
            Description
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of the event"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Date & Time
            <input
              type="datetime-local"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-300">
              Total Seats
              <input
                type="number"
                min={1}
                required
                value={totalSeats}
                onChange={(e) => setTotalSeats(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-xs text-slate-300">
              Ticket Price (USD)
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={priceDollars}
                onChange={(e) => setPriceDollars(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Publish Event"}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
        <h3 className="text-base font-semibold text-white">Manage Events</h3>
        <div className="mt-3 divide-y divide-slate-800">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
            >
              <div>
                <p className="font-medium text-white">{ev.title}</p>
                <p className="text-xs text-slate-400">
                  {ev.venue} · {ev.availableSeats}/{ev.totalSeats} seats left ·{" "}
                  {formatCurrency(ev.priceCents)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDeleteEvent(ev.id)}
                className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/10"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
        <h3 className="text-base font-semibold text-white">
          All System Bookings ({allBookings.length})
        </h3>
        <div className="mt-3 divide-y divide-slate-800">
          {allBookings.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs text-slate-300"
            >
              <div>
                <span className="font-semibold text-white">{b.event.title}</span>{" "}
                · {b.user?.email ?? `User #${b.userId}`}
              </div>
              <div>
                {b.seats} seat(s) · {formatCurrency(b.totalPriceCents)} ·{" "}
                <span className="font-medium">{b.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
