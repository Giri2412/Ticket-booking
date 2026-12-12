import { useState } from "react";
import { formatCurrency } from "../api";
import type { EventItem, EventPagination } from "../types";

export type EventSort = "date_asc" | "price_asc" | "price_desc";

interface EventListProps {
  events: EventItem[];
  pagination: EventPagination;
  search: string;
  category: string;
  minPriceDollars: string;
  maxPriceDollars: string;
  fromDate: string;
  toDate: string;
  availableOnly: boolean;
  sort: EventSort;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onMinPriceChange: (value: string) => void;
  onMaxPriceChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onAvailableOnlyChange: (value: boolean) => void;
  onSortChange: (value: EventSort) => void;
  onClearFilters: () => void;
  onPageChange: (page: number) => void;
  isAuthenticated: boolean;
  onBook: (eventId: number, tickets: number) => Promise<void>;
}

export function EventList({
  events,
  pagination,
  search,
  category,
  minPriceDollars,
  maxPriceDollars,
  fromDate,
  toDate,
  availableOnly,
  sort,
  onSearchChange,
  onCategoryChange,
  onMinPriceChange,
  onMaxPriceChange,
  onFromDateChange,
  onToDateChange,
  onAvailableOnlyChange,
  onSortChange,
  onClearFilters,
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
    <section className="space-y-6">
      <div className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-2xl font-normal tracking-tight text-[#111827]">
              Upcoming Events
            </h2>
            <p className="mt-1 text-sm text-[#4b5565] tabular-nums">
              Showing {events.length} of {pagination.total} events with live
              seat availability
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search title, venue, code"
              className="w-full sm:w-56 rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3.5 py-2 text-sm text-[#111827] placeholder-[#6b7487] focus:border-[#1d4ed8] focus:outline-none"
            />

            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-2 text-sm text-[#111827] focus:border-[#1d4ed8] focus:outline-none"
            >
              <option value="">All categories</option>
              <option value="concert">Concert</option>
              <option value="conference">Conference</option>
              <option value="sports">Sports</option>
              <option value="theatre">Theatre</option>
            </select>

            <select
              aria-label="Sort events"
              value={sort}
              onChange={(e) => onSortChange(e.target.value as EventSort)}
              className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-2 text-sm text-[#111827] focus:border-[#1d4ed8] focus:outline-none"
            >
              <option value="date_asc">Date: Soonest first</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-2 text-xs font-medium text-[#4b5565]">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => onAvailableOnlyChange(e.target.checked)}
                className="accent-[#1d4ed8]"
              />
              Available seats only
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#111827]/10 bg-[#ffffff] px-4 py-3 text-xs text-[#4b5565]">
          <label className="flex items-center gap-2">
            <span>From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => onFromDateChange(e.target.value)}
              className="rounded-md border border-[#111827]/15 bg-[#f5f7fa] px-2.5 py-1 text-xs text-[#111827]"
            />
          </label>
          <label className="flex items-center gap-2">
            <span>To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => onToDateChange(e.target.value)}
              className="rounded-md border border-[#111827]/15 bg-[#f5f7fa] px-2.5 py-1 text-xs text-[#111827]"
            />
          </label>
          <label className="flex items-center gap-2">
            <span>Min $</span>
            <input
              type="number"
              min={0}
              step="1"
              value={minPriceDollars}
              onChange={(e) => onMinPriceChange(e.target.value)}
              placeholder="0"
              className="w-20 rounded-md border border-[#111827]/15 bg-[#f5f7fa] px-2.5 py-1 text-xs text-[#111827]"
            />
          </label>
          <label className="flex items-center gap-2">
            <span>Max $</span>
            <input
              type="number"
              min={0}
              step="1"
              value={maxPriceDollars}
              onChange={(e) => onMaxPriceChange(e.target.value)}
              placeholder="Any"
              className="w-20 rounded-md border border-[#111827]/15 bg-[#f5f7fa] px-2.5 py-1 text-xs text-[#111827]"
            />
          </label>
          {(search ||
            category ||
            fromDate ||
            toDate ||
            minPriceDollars ||
            maxPriceDollars ||
            availableOnly) && (
            <button
              type="button"
              onClick={onClearFilters}
              className="ml-auto rounded-md border border-[#111827]/15 bg-[#f5f7fa] px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#eceff4]"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#111827]/15 bg-[#ffffff] p-12 text-center text-sm text-[#4b5565]">
          No events match your current filters
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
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
                className="flex flex-col justify-between rounded-xl border border-[#111827]/10 bg-[#ffffff] p-6 shadow-[0_1px_2px_rgba(17,24,39,0.05)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-[#eceff4] px-2 py-0.5 font-mono text-[11px] font-medium text-[#4b5565]">
                      {event.code}
                    </span>
                    <span className="text-xs font-medium capitalize text-[#6b7487]">
                      {event.category}
                    </span>
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-3">
                    <h3 className="text-base font-semibold leading-snug text-[#111827]">
                      {event.title}
                    </h3>
                    <span className="shrink-0 rounded-md border border-[#1d4ed8]/20 bg-[#1d4ed8]/8 px-2.5 py-1 font-mono text-xs font-medium text-[#1d4ed8] tabular-nums">
                      {formatCurrency(event.priceCents)}
                    </span>
                  </div>

                  <p className="mt-2 text-sm leading-relaxed text-[#4b5565]">
                    {event.description || "General admission seating."}
                  </p>

                  <dl className="mt-5 space-y-2 border-t border-dashed border-[#111827]/12 pt-4 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#6b7487]">Venue</dt>
                      <dd className="font-medium text-[#111827]">
                        {event.venue}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#6b7487]">Date</dt>
                      <dd className="font-medium text-[#111827] tabular-nums">
                        {new Date(event.date).toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#6b7487]">Availability</dt>
                      <dd
                        className={`font-medium tabular-nums ${
                          soldOut ? "text-[#dc2626]" : "text-[#16a34a]"
                        }`}
                      >
                        {event.availableSeats} / {event.totalSeats} seats
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#eceff4]">
                    <div
                      className="h-full bg-[#1d4ed8] transition-[width] duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(0, occupancyPct))}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="mt-5 pt-1">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => openCheckout(event)}
                    className="w-full rounded-lg bg-[#111827] px-4 py-2.5 text-sm font-medium text-[#ffffff] transition-colors duration-150 hover:bg-[#1f2937] disabled:cursor-not-allowed disabled:bg-[#eceff4] disabled:text-[#6b7487]"
                  >
                    {isPast
                      ? "Event Started"
                      : soldOut
                        ? "Sold Out"
                        : !isAuthenticated
                          ? "Sign in to Book"
                          : "Book"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[#111827]/10 pt-4 text-xs text-[#4b5565] tabular-nums">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 font-medium text-[#111827] disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-3 py-1.5 font-medium text-[#111827] disabled:opacity-40"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#111827]/12 bg-[#ffffff] p-6 shadow-[0_12px_32px_rgba(17,24,39,0.16)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#1d4ed8]">
                  Review Reservation · {checkoutEvent.code}
                </p>
                <h3
                  id="checkout-modal-title"
                  className="mt-1 font-display text-xl text-[#111827]"
                >
                  {checkoutEvent.title}
                </h3>
                <p className="mt-0.5 text-xs text-[#4b5565]">
                  {checkoutEvent.venue} ·{" "}
                  {new Date(checkoutEvent.date).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutEvent(null)}
                className="rounded-md px-2 py-1 text-xs font-medium text-[#4b5565] hover:bg-[#eceff4] hover:text-[#111827]"
              >
                Close
              </button>
            </div>

            <div className="mt-5 space-y-4 rounded-xl border border-[#111827]/10 bg-[#f5f7fa] p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#4b5565]">Number of tickets</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease tickets"
                    onClick={() =>
                      setCheckoutSeats((s) => Math.max(1, s - 1))
                    }
                    className="h-8 w-8 rounded-md border border-[#111827]/15 bg-[#ffffff] text-[#111827] hover:bg-[#eceff4]"
                  >
                    -
                  </button>
                  <span className="w-8 text-center font-semibold text-[#111827] tabular-nums">
                    {checkoutSeats}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase tickets"
                    onClick={() =>
                      setCheckoutSeats((s) =>
                        Math.min(checkoutEvent.availableSeats, s + 1)
                      )
                    }
                    className="h-8 w-8 rounded-md border border-[#111827]/15 bg-[#ffffff] text-[#111827] hover:bg-[#eceff4]"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex justify-between text-xs text-[#4b5565] tabular-nums">
                <span>Price per ticket</span>
                <span>{formatCurrency(checkoutEvent.priceCents)}</span>
              </div>

              <div className="flex justify-between border-t border-dashed border-[#111827]/15 pt-3 text-sm font-semibold text-[#111827] tabular-nums">
                <span>Total due</span>
                <span className="text-[#1d4ed8]">
                  {formatCurrency(checkoutSeats * checkoutEvent.priceCents)}
                </span>
              </div>
            </div>

            {checkoutError && (
              <p
                className="mt-3 text-xs font-medium text-[#dc2626]"
                role="alert"
              >
                {checkoutError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCheckoutEvent(null)}
                className="rounded-lg border border-[#111827]/15 bg-[#ffffff] px-4 py-2 text-sm font-medium text-[#4b5565] hover:text-[#111827]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmBooking}
                className="rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#1e40af] disabled:opacity-50"
              >
                {submitting ? "Confirming..." : "Confirm Booking"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
