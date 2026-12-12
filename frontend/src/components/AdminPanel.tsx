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
      <div>
        <h2 className="font-display text-2xl font-normal tracking-tight text-[#1f1b16]">
          Box Office Administration
        </h2>
        <p className="mt-1 text-sm text-[#5e554a]">
          Track confirmed revenue, manage event capacity, and audit reservations
        </p>
      </div>

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] p-5 shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
            <p className="text-xs font-medium text-[#7b7266]">
              Confirmed Revenue
            </p>
            <p className="mt-2 text-2xl font-medium text-[#b84a27] tabular-nums">
              {formatCurrency(stats.totalRevenueCents)}
            </p>
          </div>
          <div className="rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] p-5 shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
            <p className="text-xs font-medium text-[#7b7266]">Seats Sold</p>
            <p className="mt-2 text-2xl font-medium text-[#1f1b16] tabular-nums">
              {stats.seatsSold}
            </p>
          </div>
          <div className="rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] p-5 shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
            <p className="text-xs font-medium text-[#7b7266]">
              Confirmed Bookings
            </p>
            <p className="mt-2 text-2xl font-medium text-[#1f1b16] tabular-nums">
              {stats.confirmedBookings}{" "}
              <span className="text-xs font-normal text-[#7b7266]">
                / {stats.totalBookings} total
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] p-5 shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
            <p className="text-xs font-medium text-[#7b7266]">Active Events</p>
            <p className="mt-2 text-2xl font-medium text-[#1f1b16] tabular-nums">
              {stats.totalEvents}
            </p>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] p-6 shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
        <h3 className="text-base font-semibold text-[#1f1b16]">
          Create New Event
        </h3>
        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#5e554a]">
            Title
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Summer Jazz Festival"
              className="mt-1.5 w-full rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-2 text-sm text-[#1f1b16]"
            />
          </label>
          <label className="block text-xs font-medium text-[#5e554a]">
            Venue
            <input
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Harbor Amphitheater"
              className="mt-1.5 w-full rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-2 text-sm text-[#1f1b16]"
            />
          </label>
          <label className="block text-xs font-medium text-[#5e554a] sm:col-span-2">
            Description
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of the event"
              className="mt-1.5 w-full rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-2 text-sm text-[#1f1b16]"
            />
          </label>
          <label className="block text-xs font-medium text-[#5e554a]">
            Date & Time
            <input
              type="datetime-local"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-2 text-sm text-[#1f1b16]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[#5e554a]">
              Total Seats
              <input
                type="number"
                min={1}
                required
                value={totalSeats}
                onChange={(e) => setTotalSeats(Number(e.target.value) || 1)}
                className="mt-1.5 w-full rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-2 text-sm text-[#1f1b16]"
              />
            </label>
            <label className="block text-xs font-medium text-[#5e554a]">
              Ticket Price (USD)
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={priceDollars}
                onChange={(e) => setPriceDollars(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-2 text-sm text-[#1f1b16]"
              />
            </label>
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#1f1b16] px-4 py-2 text-sm font-medium text-[#fdfbf7] hover:bg-[#352f28] disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Publish Event"}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] p-6 shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
        <h3 className="text-base font-semibold text-[#1f1b16]">Manage Events</h3>
        <div className="mt-3 divide-y divide-[#1f1b16]/10">
          {events.map((ev) => (
            <div key={ev.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-[#1f1b16]">{ev.title}</p>
                  <p className="text-xs text-[#5e554a] tabular-nums">
                    {ev.venue} · {ev.availableSeats}/{ev.totalSeats} seats left
                    · {formatCurrency(ev.priceCents)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(ev)}
                    className="rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-1.5 text-xs font-medium text-[#1f1b16] hover:bg-[#efe9df]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEvent(ev.id)}
                    className="rounded-lg border border-[#b91c1c]/30 bg-[#fbeeed]/60 px-3 py-1.5 text-xs font-medium text-[#b91c1c] hover:bg-[#fbeeed]"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {editingId === ev.id && (
                <form
                  onSubmit={handleSaveEdit}
                  className="mt-4 grid gap-3 rounded-lg border border-[#1f1b16]/12 bg-[#f7f4ee] p-4 sm:grid-cols-2"
                >
                  <label className="block text-xs font-medium text-[#5e554a]">
                    Title
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#1f1b16]/15 bg-[#fdfbf7] px-3 py-1.5 text-sm text-[#1f1b16]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#5e554a]">
                    Venue
                    <input
                      type="text"
                      required
                      value={editVenue}
                      onChange={(e) => setEditVenue(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#1f1b16]/15 bg-[#fdfbf7] px-3 py-1.5 text-sm text-[#1f1b16]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#5e554a] sm:col-span-2">
                    Description
                    <input
                      type="text"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#1f1b16]/15 bg-[#fdfbf7] px-3 py-1.5 text-sm text-[#1f1b16]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#5e554a]">
                    Date & Time
                    <input
                      type="datetime-local"
                      required
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#1f1b16]/15 bg-[#fdfbf7] px-3 py-1.5 text-sm text-[#1f1b16]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-medium text-[#5e554a]">
                      Total Seats
                      <input
                        type="number"
                        min={1}
                        required
                        value={editTotalSeats}
                        onChange={(e) =>
                          setEditTotalSeats(Number(e.target.value) || 1)
                        }
                        className="mt-1 w-full rounded-lg border border-[#1f1b16]/15 bg-[#fdfbf7] px-3 py-1.5 text-sm text-[#1f1b16]"
                      />
                    </label>
                    <label className="block text-xs font-medium text-[#5e554a]">
                      Price (USD)
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        value={editPriceDollars}
                        onChange={(e) => setEditPriceDollars(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#1f1b16]/15 bg-[#fdfbf7] px-3 py-1.5 text-sm text-[#1f1b16]"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-[#1f1b16]/15 bg-[#fdfbf7] px-3 py-1.5 text-xs font-medium text-[#5e554a]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="rounded-lg bg-[#b84a27] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#9f3e1f]"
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

      <div className="rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] p-6 shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[#1f1b16]">
            All System Bookings ({filteredBookings.length})
          </h3>
          <div className="inline-flex rounded-lg border border-[#1f1b16]/10 bg-[#efe9df] p-1 text-xs">
            {(["ALL", "CONFIRMED", "CANCELLED"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setBookingFilter(status)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors duration-150 ${
                  bookingFilter === status
                    ? "bg-[#fdfbf7] text-[#1f1b16] shadow-[0_1px_2px_rgba(31,27,22,0.08)]"
                    : "text-[#5e554a] hover:text-[#1f1b16]"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 divide-y divide-[#1f1b16]/10">
          {filteredBookings.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs text-[#5e554a] tabular-nums"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[#7b7266]">
                  {b.referenceCode || `TKT-${String(b.id).padStart(6, "0")}`}
                </span>
                <span className="font-semibold text-[#1f1b16]">
                  {b.event.title}
                </span>
                <span className="text-[#7b7266]">
                  · {b.user?.email ?? `User #${b.userId}`}
                </span>
              </div>
              <div>
                {b.seats} seat(s) · {formatCurrency(b.totalPriceCents)} ·{" "}
                <span
                  className={
                    b.status === "CONFIRMED"
                      ? "font-medium text-[#15803d]"
                      : "font-medium text-[#7b7266]"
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
