import { useState } from "react";
import { formatCurrency } from "../api";
import type { EventItem, EventPagination } from "../types";

export type EventSort = "date_asc" | "price_asc" | "price_desc";

interface EventListProps {
  events: EventItem[];
  pagination: EventPagination;
  search: string;
  availableOnly: boolean;
  sort: EventSort;
  onSearchChange: (value: string) => void;
  onAvailableOnlyChange: (value: boolean) => void;
  onSortChange: (value: EventSort) => void;
  onPageChange: (page: number) => void;
  isAuthenticated: boolean;
  onBook: (eventId: number, seats: number) => Promise<void>;
}

export function EventList({
  events,
  pagination,
  search,
  availableOnly,
  sort,
  onSearchChange,
  onAvailableOnlyChange,
  onSortChange,
  onPageChange,
  isAuthenticated,
  onBook,
}: EventListProps) {
  const [checkoutEvent, setCheckoutEvent] = useState<EventItem | null>(null);
  const [checkoutSeats, setCheckoutSeats] = useState(1);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function openCheckout(event: EventItem) {
    setCheckoutEvent(event);
    setCheckoutSeats(1);
    setCheckoutError(null);
  }

  async function handleConfirmBooking() {
    if (!checkoutEvent) return;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      await onBook(checkoutEvent.id, checkoutSeats);
      setCheckoutEvent(null);
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "Could not complete booking"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">Upcoming Events</h2>
          <p className="text-sm text-slate-400">
            Showing {events.length} of {pagination.total} events with live seat
            availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search title, venue, description..."
            className="w-full sm:w-64 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />

          <select
            aria-label="Sort events"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as EventSort)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="date_asc">Date: Soonest first</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => onAvailableOnlyChange(e.target.checked)}
              className="accent-emerald-500"
            />
            Available seats only
          </label>
        </div>
      </div>

      {events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          No events match your current filters.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => {
            const soldOut = event.availableSeats <= 0;
            const isPast = new Date(event.date).getTime() <= Date.now();
            const disabled = soldOut || isPast || !isAuthenticated;
            const occupancyPct = Math.round(
              ((event.totalSeats - event.availableSeats) / event.totalSeats) *
                100
            );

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

                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, occupancyPct))}%` }}
                    />
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => openCheckout(event)}
                    className="w-full rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    {isPast
                      ? "Event Ended"
                      : soldOut
                        ? "Sold Out"
                        : !isAuthenticated
                          ? "Sign in to Reserve"
                          : "Reserve Tickets"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-slate-200 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-slate-200 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {checkoutEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-emerald-400">
                  Review Reservation
                </p>
                <h3
                  id="checkout-modal-title"
                  className="mt-0.5 text-lg font-semibold text-white"
                >
                  {checkoutEvent.title}
                </h3>
                <p className="text-xs text-slate-400">
                  {checkoutEvent.venue} ·{" "}
                  {new Date(checkoutEvent.date).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutEvent(null)}
                className="rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="mt-5 space-y-4 rounded-xl border border-slate-800 bg-slate-950 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Number of seats</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease seats"
                    onClick={() =>
                      setCheckoutSeats((s) => Math.max(1, s - 1))
                    }
                    className="h-8 w-8 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800"
                  >
                    -
                  </button>
                  <span className="w-8 text-center font-semibold text-white">
                    {checkoutSeats}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase seats"
                    onClick={() =>
                      setCheckoutSeats((s) =>
                        Math.min(checkoutEvent.availableSeats, s + 1)
                      )
                    }
                    className="h-8 w-8 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex justify-between text-xs text-slate-400">
                <span>Price per seat</span>
                <span>{formatCurrency(checkoutEvent.priceCents)}</span>
              </div>

              <div className="flex justify-between border-t border-slate-800 pt-3 text-sm font-semibold text-white">
                <span>Total due</span>
                <span className="text-emerald-400">
                  {formatCurrency(checkoutSeats * checkoutEvent.priceCents)}
                </span>
              </div>
            </div>

            {checkoutError && (
              <p className="mt-3 text-xs text-rose-400" role="alert">
                {checkoutError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCheckoutEvent(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmBooking}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? "Confirming..." : "Confirm Reservation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
