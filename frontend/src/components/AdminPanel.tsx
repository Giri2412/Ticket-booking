import { useState, type FormEvent } from "react";
import { formatCurrency } from "../api";
import type { BookingItem, BookingStats, EventItem } from "../types";

interface AdminPanelProps {
  events: EventItem[];
  allBookings: BookingItem[];
  stats: BookingStats | null;
  onCreateEvent: (payload: {
    title: string;
    description: string;
    venue: string;
    date: string;
    totalSeats: number;
    priceCents: number;
  }) => Promise<void>;
  onUpdateEvent: (
    id: number,
    payload: {
      title: string;
      description: string;
      venue: string;
      date: string;
      totalSeats: number;
      priceCents: number;
    }
  ) => Promise<void>;
  onDeleteEvent: (id: number) => Promise<void>;
}

function toLocalInputDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminPanel({
  events,
  allBookings,
  stats,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: AdminPanelProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [venue, setVenue] = useState("");
  const [date, setDate] = useState("");
  const [totalSeats, setTotalSeats] = useState(50);
  const [priceDollars, setPriceDollars] = useState("25.00");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editVenue, setEditVenue] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTotalSeats, setEditTotalSeats] = useState(50);
  const [editPriceDollars, setEditPriceDollars] = useState("25.00");
  const [savingEdit, setSavingEdit] = useState(false);

  const [bookingFilter, setBookingFilter] = useState<
    "ALL" | "CONFIRMED" | "CANCELLED"
  >("ALL");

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
    } catch {
      // Error banner is handled by parent; keep form values intact.
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(ev: EventItem) {
    setEditingId(ev.id);
    setEditTitle(ev.title);
    setEditDescription(ev.description);
    setEditVenue(ev.venue);
    setEditDate(toLocalInputDateTime(ev.date));
    setEditTotalSeats(ev.totalSeats);
    setEditPriceDollars((ev.priceCents / 100).toFixed(2));
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setSavingEdit(true);
    try {
      await onUpdateEvent(editingId, {
        title: editTitle,
        description: editDescription,
        venue: editVenue,
        date: new Date(editDate).toISOString(),
        totalSeats: editTotalSeats,
        priceCents: Math.round(Number(editPriceDollars) * 100),
      });
      setEditingId(null);
    } catch {
      // Error banner is handled by parent; keep edit form open.
    } finally {
      setSavingEdit(false);
    }
  }

  const filteredBookings =
    bookingFilter === "ALL"
      ? allBookings
      : allBookings.filter((b) => b.status === bookingFilter);

  return (
    <section className="space-y-8">
      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-xs text-slate-400">Confirmed Revenue</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-400">
              {formatCurrency(stats.totalRevenueCents)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-xs text-slate-400">Seats Sold</p>
            <p className="mt-1 text-2xl font-semibold text-white">
              {stats.seatsSold}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-xs text-slate-400">Confirmed Bookings</p>
            <p className="mt-1 text-2xl font-semibold text-white">
              {stats.confirmedBookings}{" "}
              <span className="text-xs font-normal text-slate-500">
                / {stats.totalBookings} total
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-xs text-slate-400">Active Events</p>
            <p className="mt-1 text-2xl font-semibold text-white">
              {stats.totalEvents}
            </p>
          </div>
        </div>
      )}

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
            <div key={ev.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-white">{ev.title}</p>
                  <p className="text-xs text-slate-400">
                    {ev.venue} · {ev.availableSeats}/{ev.totalSeats} seats left ·{" "}
                    {formatCurrency(ev.priceCents)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(ev)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEvent(ev.id)}
                    className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/10"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {editingId === ev.id && (
                <form
                  onSubmit={handleSaveEdit}
                  className="mt-4 grid gap-3 rounded-lg border border-slate-800 bg-slate-950 p-4 sm:grid-cols-2"
                >
                  <label className="block text-xs text-slate-300">
                    Title
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300">
                    Venue
                    <input
                      type="text"
                      required
                      value={editVenue}
                      onChange={(e) => setEditVenue(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300 sm:col-span-2">
                    Description
                    <input
                      type="text"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300">
                    Date & Time
                    <input
                      type="datetime-local"
                      required
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs text-slate-300">
                      Total Seats
                      <input
                        type="number"
                        min={1}
                        required
                        value={editTotalSeats}
                        onChange={(e) =>
                          setEditTotalSeats(Number(e.target.value) || 1)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                      />
                    </label>
                    <label className="block text-xs text-slate-300">
                      Price (USD)
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        value={editPriceDollars}
                        onChange={(e) => setEditPriceDollars(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      {savingEdit ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-white">
            All System Bookings ({filteredBookings.length})
          </h3>
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-1 text-xs">
            {(["ALL", "CONFIRMED", "CANCELLED"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setBookingFilter(status)}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  bookingFilter === status
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 divide-y divide-slate-800">
          {filteredBookings.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs text-slate-300"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-slate-400">
                  {b.referenceCode || `TKT-${String(b.id).padStart(6, "0")}`}
                </span>
                <span className="font-semibold text-white">
                  {b.event.title}
                </span>
                <span className="text-slate-400">
                  · {b.user?.email ?? `User #${b.userId}`}
                </span>
              </div>
              <div>
                {b.seats} seat(s) · {formatCurrency(b.totalPriceCents)} ·{" "}
                <span
                  className={
                    b.status === "CONFIRMED"
                      ? "font-medium text-emerald-400"
                      : "font-medium text-slate-400"
                  }
                >
                  {b.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
