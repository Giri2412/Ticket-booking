import { useState, type FormEvent } from "react";
import { formatCurrency } from "../api";
import type { BookingItem, BookingStats, EventItem } from "../types";

interface AdminPanelProps {
  events: EventItem[];
  allBookings: BookingItem[];
  stats: BookingStats | null;
  onCreateEvent: (payload: {
    code: string;
    title: string;
    description: string;
    venue: string;
    category: string;
    date: string;
    totalSeats: number;
    priceCents: number;
  }) => Promise<void>;
  onUpdateEvent: (
    id: number,
    payload: {
      code: string;
      title: string;
      description: string;
      venue: string;
      category: string;
      date: string;
      totalSeats: number;
      priceCents: number;
    }
  ) => Promise<void>;
  onAddSeats: (id: number, seats: number) => Promise<void>;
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
  onAddSeats,
  onDeleteEvent,
}: AdminPanelProps) {
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [venue, setVenue] = useState("");
  const [category, setCategory] = useState("concert");
  const [date, setDate] = useState("");
  const [totalSeats, setTotalSeats] = useState(50);
  const [priceDollars, setPriceDollars] = useState("25.00");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editVenue, setEditVenue] = useState("");
  const [editCategory, setEditCategory] = useState("concert");
  const [editDate, setEditDate] = useState("");
  const [editTotalSeats, setEditTotalSeats] = useState(50);
  const [editPriceDollars, setEditPriceDollars] = useState("25.00");
  const [savingEdit, setSavingEdit] = useState(false);

  const [seatAdditions, setSeatAdditions] = useState<Record<number, number>>(
    {}
  );
  const [addingSeatsId, setAddingSeatsId] = useState<number | null>(null);

  const [bookingFilter, setBookingFilter] = useState<
    "ALL" | "CONFIRMED" | "CANCELLED"
  >("ALL");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const priceCents = Math.round(Number(priceDollars) * 100);
      await onCreateEvent({
        code,
        title,
        description,
        venue,
        category,
        date: new Date(date).toISOString(),
        totalSeats,
        priceCents,
      });
      setCode("");
      setTitle("");
      setDescription("");
      setVenue("");
      setCategory("concert");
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
    setEditCode(ev.code);
    setEditTitle(ev.title);
    setEditDescription(ev.description);
    setEditVenue(ev.venue);
    setEditCategory(ev.category);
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
        code: editCode,
        title: editTitle,
        description: editDescription,
        venue: editVenue,
        category: editCategory,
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

  async function handleAddSeatsClick(eventId: number) {
    const seats = seatAdditions[eventId] ?? 10;
    setAddingSeatsId(eventId);
    try {
      await onAddSeats(eventId, seats);
    } finally {
      setAddingSeatsId(null);
    }
  }

  const filteredBookings =
    bookingFilter === "ALL"
      ? allBookings
      : allBookings.filter((b) => b.status === bookingFilter);

  function exportBookingsCsv() {
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = [
      "Reference",
      "EventCode",
      "EventTitle",
      "UserEmail",
      "Tickets",
      "TotalINR",
      "Status",
      "BookedAt",
    ];
    const rows = filteredBookings.map((b) => [
      b.referenceCode || `TKT-${String(b.id).padStart(6, "0")}`,
      b.event.code,
      b.event.title,
      b.user?.email ?? `User #${b.userId}`,
      b.seats,
      (b.totalPriceCents / 100).toFixed(2),
      b.status,
      b.createdAt,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `eventora-bookings-${bookingFilter.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-normal tracking-tight text-[#111827]">
          Box Office Administration
        </h2>
        <p className="mt-1 text-sm text-[#4b5565]">
          Track confirmed revenue, manage events and seat capacity, and audit
          reservations
        </p>
      </div>

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-5 shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
            <p className="text-xs font-medium text-[#6b7487]">
              Confirmed Revenue
            </p>
            <p className="mt-2 text-2xl font-medium text-[#1d4ed8] tabular-nums">
              {formatCurrency(stats.totalRevenueCents)}
            </p>
          </div>
          <div className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-5 shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
            <p className="text-xs font-medium text-[#6b7487]">Seats Sold</p>
            <p className="mt-2 text-2xl font-medium text-[#111827] tabular-nums">
              {stats.seatsSold}
            </p>
          </div>
          <div className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-5 shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
            <p className="text-xs font-medium text-[#6b7487]">
              Confirmed Bookings
            </p>
            <p className="mt-2 text-2xl font-medium text-[#111827] tabular-nums">
              {stats.confirmedBookings}{" "}
              <span className="text-xs font-normal text-[#6b7487]">
                / {stats.totalBookings} total
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-5 shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
            <p className="text-xs font-medium text-[#6b7487]">Active Events</p>
            <p className="mt-2 text-2xl font-medium text-[#111827] tabular-nums">
              {stats.totalEvents}
            </p>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-6 shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
        <h3 className="text-base font-semibold text-[#111827]">
          Create New Event
        </h3>
        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#4b5565]">
            Event Code
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="EVT-401"
              className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
            />
          </label>
          <label className="block text-xs font-medium text-[#4b5565]">
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
            >
              <option value="concert">Concert</option>
              <option value="conference">Conference</option>
              <option value="sports">Sports</option>
              <option value="theatre">Theatre</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-[#4b5565]">
            Title
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Summer Jazz Festival"
              className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
            />
          </label>
          <label className="block text-xs font-medium text-[#4b5565]">
            Venue
            <input
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Harbor Amphitheater"
              className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
            />
          </label>
          <label className="block text-xs font-medium text-[#4b5565] sm:col-span-2">
            Description
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of the event"
              className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
            />
          </label>
          <label className="block text-xs font-medium text-[#4b5565]">
            Date & Time
            <input
              type="datetime-local"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[#4b5565]">
              Total Seats
              <input
                type="number"
                min={1}
                required
                value={totalSeats}
                onChange={(e) => setTotalSeats(Number(e.target.value) || 1)}
                className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
              />
            </label>
            <label className="block text-xs font-medium text-[#4b5565]">
              Ticket Price (INR ₹)
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={priceDollars}
                onChange={(e) => setPriceDollars(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827]"
              />
            </label>
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#111827] px-4 py-2 text-sm font-medium text-[#ffffff] hover:bg-[#1f2937] disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Publish Event"}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-6 shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
        <h3 className="text-base font-semibold text-[#111827]">Manage Events</h3>
        <div className="mt-3 divide-y divide-[#111827]/10">
          {events.map((ev) => (
            <div key={ev.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-[#111827]">
                    <span className="mr-2 rounded bg-[#eceff4] px-1.5 py-0.5 font-mono text-[11px] text-[#4b5565]">
                      {ev.code}
                    </span>
                    {ev.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[#4b5565] tabular-nums">
                    {ev.category} · {ev.venue} · {ev.availableSeats}/
                    {ev.totalSeats} seats left · {formatCurrency(ev.priceCents)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      aria-label={`Seats to add to ${ev.title}`}
                      value={seatAdditions[ev.id] ?? 10}
                      onChange={(e) =>
                        setSeatAdditions((prev) => ({
                          ...prev,
                          [ev.id]: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-16 rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-2 py-1 text-xs text-[#111827]"
                    />
                    <button
                      type="button"
                      disabled={addingSeatsId === ev.id}
                      onClick={() => handleAddSeatsClick(ev.id)}
                      className="rounded-lg border border-[#1d4ed8]/30 bg-[#1d4ed8]/8 px-2.5 py-1.5 text-xs font-medium text-[#1d4ed8] hover:bg-[#1d4ed8]/15 disabled:opacity-50"
                    >
                      {addingSeatsId === ev.id ? "Adding..." : "Add Seats"}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(ev)}
                    className="rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#eceff4]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEvent(ev.id)}
                    className="rounded-lg border border-[#dc2626]/30 bg-[#fef2f2]/60 px-3 py-1.5 text-xs font-medium text-[#dc2626] hover:bg-[#fef2f2]"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {editingId === ev.id && (
                <form
                  onSubmit={handleSaveEdit}
                  className="mt-4 grid gap-3 rounded-lg border border-[#111827]/12 bg-[#f5f7fa] p-4 sm:grid-cols-2"
                >
                  <label className="block text-xs font-medium text-[#4b5565]">
                    Event Code
                    <input
                      type="text"
                      required
                      value={editCode}
                      onChange={(e) => setEditCode(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-sm text-[#111827]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#4b5565]">
                    Category
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-sm text-[#111827]"
                    >
                      <option value="concert">Concert</option>
                      <option value="conference">Conference</option>
                      <option value="sports">Sports</option>
                      <option value="theatre">Theatre</option>
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-[#4b5565]">
                    Title
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-sm text-[#111827]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#4b5565]">
                    Venue
                    <input
                      type="text"
                      required
                      value={editVenue}
                      onChange={(e) => setEditVenue(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-sm text-[#111827]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#4b5565] sm:col-span-2">
                    Description
                    <input
                      type="text"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-sm text-[#111827]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#4b5565]">
                    Date & Time
                    <input
                      type="datetime-local"
                      required
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-sm text-[#111827]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-medium text-[#4b5565]">
                      Total Seats
                      <input
                        type="number"
                        min={1}
                        required
                        value={editTotalSeats}
                        onChange={(e) =>
                          setEditTotalSeats(Number(e.target.value) || 1)
                        }
                        className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-sm text-[#111827]"
                      />
                    </label>
                    <label className="block text-xs font-medium text-[#4b5565]">
                      Price (INR ₹)
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        value={editPriceDollars}
                        onChange={(e) => setEditPriceDollars(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-sm text-[#111827]"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 text-xs font-medium text-[#4b5565]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="rounded-lg bg-[#1d4ed8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1e40af]"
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

      <div className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-6 shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[#111827]">
            All System Bookings ({filteredBookings.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={filteredBookings.length === 0}
              onClick={exportBookingsCsv}
              className="rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#eceff4] disabled:opacity-40"
            >
              Export CSV
            </button>
            <div className="inline-flex rounded-lg border border-[#111827]/10 bg-[#eceff4] p-1 text-xs">
            {(["ALL", "CONFIRMED", "CANCELLED"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setBookingFilter(status)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors duration-150 ${
                  bookingFilter === status
                    ? "bg-[#ffffff] text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.08)]"
                    : "text-[#4b5565] hover:text-[#111827]"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
          </div>
        </div>
        <div className="mt-3 divide-y divide-[#111827]/10">
          {filteredBookings.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs text-[#4b5565] tabular-nums"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[#6b7487]">
                  {b.referenceCode || `TKT-${String(b.id).padStart(6, "0")}`}
                </span>
                <span className="font-semibold text-[#111827]">
                  {b.event.title}
                </span>
                <span className="text-[#6b7487]">
                  · {b.user?.email ?? `User #${b.userId}`}
                </span>
              </div>
              <div>
                {b.seats} ticket(s) · {formatCurrency(b.totalPriceCents)} ·{" "}
                <span
                  className={
                    b.status === "CONFIRMED"
                      ? "font-medium text-[#16a34a]"
                      : "font-medium text-[#6b7487]"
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
