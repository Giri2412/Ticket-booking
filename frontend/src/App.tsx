import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { AdminPanel } from "./components/AdminPanel";
import { AuthPanel } from "./components/AuthPanel";
import { EventList, type EventSort } from "./components/EventList";
import { MyBookings } from "./components/MyBookings";
import type {
  BookingItem,
  BookingStats,
  EventItem,
  EventPagination,
  User,
} from "./types";

const TOKEN_STORAGE_KEY = "ticket_booking_token";

type Tab = "events" | "bookings" | "admin";

export function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>("events");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [minPriceDollars, setMinPriceDollars] = useState("");
  const [maxPriceDollars, setMaxPriceDollars] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sort, setSort] = useState<EventSort>("date_asc");
  const [page, setPage] = useState(1);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [pagination, setPagination] = useState<EventPagination>({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
  });
  const [myBookings, setMyBookings] = useState<BookingItem[]>([]);
  const [allBookings, setAllBookings] = useState<BookingItem[]>([]);
  const [stats, setStats] = useState<BookingStats | null>(null);
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const loadEvents = useCallback(async () => {
    setLoadingEvents(true);
    try {
      const minPrice =
        minPriceDollars !== ""
          ? Math.round(Number(minPriceDollars) * 100)
          : undefined;
      const maxPrice =
        maxPriceDollars !== ""
          ? Math.round(Number(maxPriceDollars) * 100)
          : undefined;

      const res = await api.searchEvents({
        q: search,
        category,
        from: fromDate
          ? new Date(`${fromDate}T00:00:00`).toISOString()
          : undefined,
        to: toDate ? new Date(`${toDate}T23:59:59`).toISOString() : undefined,
        minPrice:
          minPrice !== undefined && Number.isFinite(minPrice)
            ? minPrice
            : undefined,
        maxPrice:
          maxPrice !== undefined && Number.isFinite(maxPrice)
            ? maxPrice
            : undefined,
        availableOnly,
        sort,
        page,
        limit: 12,
      });
      setEvents(res.events);
      setPagination(res.pagination);
    } finally {
      setLoadingEvents(false);
    }
  }, [
    search,
    category,
    minPriceDollars,
    maxPriceDollars,
    fromDate,
    toDate,
    availableOnly,
    sort,
    page,
  ]);

  const loadUserWorkspace = useCallback(
    async (activeToken: string, activeUser: User) => {
      const mine = await api.myBookings(activeToken);
      setMyBookings(mine.bookings);
      if (activeUser.role === "ADMIN") {
        const [all, statsRes] = await Promise.all([
          api.allBookings(activeToken),
          api.bookingStats(activeToken),
        ]);
        setAllBookings(all.bookings);
        setStats(statsRes.stats);
      } else {
        setAllBookings([]);
        setStats(null);
      }
    },
    []
  );

  useEffect(() => {
    loadEvents().catch((err) =>
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to load events",
      })
    );
  }, [loadEvents]);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setMyBookings([]);
      setAllBookings([]);
      setStats(null);
      return;
    }

    api
      .me(token)
      .then((res) => {
        setUser(res.user);
        return loadUserWorkspace(token, res.user);
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
        setUser(null);
      });
  }, [token, loadUserWorkspace]);

  function handleAuthenticated(nextUser: User, nextToken: string) {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setNotice({ kind: "success", text: `Signed in as ${nextUser.name}` });
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setTab("events");
    setNotice({ kind: "success", text: "Signed out" });
  }

  async function handleBookingSuccess(tickets: number) {
    if (!token || !user) return;
    await Promise.all([loadEvents(), loadUserWorkspace(token, user)]);
    setNotice({
      kind: "success",
      text: `Payment verified and booked ${tickets} ${tickets === 1 ? "ticket" : "tickets"}`,
    });
  }

  async function handleCancelBooking(bookingId: number) {
    if (!token || !user) return;
    try {
      await api.cancelBooking(token, bookingId);
      await Promise.all([loadEvents(), loadUserWorkspace(token, user)]);
      setNotice({
        kind: "success",
        text: "Booking cancelled and seats restored",
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Cancellation failed",
      });
    }
  }

  async function handleCreateEvent(payload: {
    code: string;
    title: string;
    description: string;
    venue: string;
    category: string;
    date: string;
    totalSeats: number;
    priceCents: number;
  }) {
    if (!token || !user) return;
    try {
      await api.createEvent(token, payload);
      await Promise.all([loadEvents(), loadUserWorkspace(token, user)]);
      setNotice({ kind: "success", text: "Event published" });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not create event",
      });
      throw err;
    }
  }

  async function handleUpdateEvent(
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
  ) {
    if (!token || !user) return;
    try {
      await api.updateEvent(token, id, payload);
      await Promise.all([loadEvents(), loadUserWorkspace(token, user)]);
      setNotice({ kind: "success", text: "Event updated" });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not update event",
      });
      throw err;
    }
  }

  async function handleAddSeats(id: number, seats: number) {
    if (!token || !user) return;
    try {
      await api.addSeats(token, id, seats);
      await Promise.all([loadEvents(), loadUserWorkspace(token, user)]);
      setNotice({ kind: "success", text: `Added ${seats} seats to event` });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not add seats",
      });
    }
  }

  async function handleDeleteEvent(id: number) {
    if (!token || !user) return;
    try {
      await api.deleteEvent(token, id);
      await Promise.all([loadEvents(), loadUserWorkspace(token, user)]);
      setNotice({ kind: "success", text: "Event deleted" });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not delete event",
      });
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#111827]">
      <header className="border-b border-[#111827]/10 bg-[#ffffff] print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1d4ed8]" />
            <div>
              <h1 className="font-display text-lg font-medium tracking-tight text-[#111827]">
                Eventora Box Office
              </h1>
              <p className="text-xs text-[#6b7487]">
                Reserved seating and digital event passes
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("events")}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
                tab === "events"
                  ? "bg-[#eceff4] text-[#111827]"
                  : "text-[#4b5565] hover:text-[#111827]"
              }`}
            >
              Events
            </button>

            {user && (
              <button
                type="button"
                onClick={() => setTab("bookings")}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 tabular-nums ${
                  tab === "bookings"
                    ? "bg-[#eceff4] text-[#111827]"
                    : "text-[#4b5565] hover:text-[#111827]"
                }`}
              >
                My Bookings ({myBookings.length})
              </button>
            )}

            {user?.role === "ADMIN" && (
              <button
                type="button"
                onClick={() => setTab("admin")}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
                  tab === "admin"
                    ? "bg-[#eceff4] text-[#111827]"
                    : "text-[#4b5565] hover:text-[#111827]"
                }`}
              >
                Admin
              </button>
            )}

            {user && (
              <div className="ml-2 flex items-center gap-3 border-l border-[#111827]/10 pl-3 text-xs">
                <span className="text-[#4b5565]">
                  {user.name}{" "}
                  <span className="rounded bg-[#eceff4] px-1.5 py-0.5 font-mono text-[10px] text-[#1d4ed8]">
                    {user.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-md border border-[#111827]/15 bg-[#ffffff] px-2.5 py-1 font-medium text-[#4b5565] hover:text-[#111827]"
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {notice && (
          <div
            role="status"
            className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm print:hidden ${
              notice.kind === "success"
                ? "border-[#16a34a]/25 bg-[#ecfdf5] text-[#16a34a]"
                : "border-[#dc2626]/25 bg-[#fef2f2] text-[#dc2626]"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-medium opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {!user && <AuthPanel onAuthenticated={handleAuthenticated} />}

        {tab === "events" && (
          <EventList
            token={token}
            loading={loadingEvents}
            events={events}
            pagination={pagination}
            search={search}
            category={category}
            minPriceDollars={minPriceDollars}
            maxPriceDollars={maxPriceDollars}
            fromDate={fromDate}
            toDate={toDate}
            availableOnly={availableOnly}
            sort={sort}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            onCategoryChange={(val) => {
              setCategory(val);
              setPage(1);
            }}
            onMinPriceChange={(val) => {
              setMinPriceDollars(val);
              setPage(1);
            }}
            onMaxPriceChange={(val) => {
              setMaxPriceDollars(val);
              setPage(1);
            }}
            onFromDateChange={(val) => {
              setFromDate(val);
              setPage(1);
            }}
            onToDateChange={(val) => {
              setToDate(val);
              setPage(1);
            }}
            onAvailableOnlyChange={(val) => {
              setAvailableOnly(val);
              setPage(1);
            }}
            onSortChange={(val) => {
              setSort(val);
              setPage(1);
            }}
            onClearFilters={() => {
              setSearch("");
              setCategory("");
              setFromDate("");
              setToDate("");
              setMinPriceDollars("");
              setMaxPriceDollars("");
              setAvailableOnly(false);
              setSort("date_asc");
              setPage(1);
            }}
            onPageChange={setPage}
            isAuthenticated={Boolean(user)}
            onBooked={handleBookingSuccess}
            onViewBookings={() => setTab("bookings")}
          />
        )}

        {tab === "bookings" && user && (
          <MyBookings bookings={myBookings} onCancel={handleCancelBooking} />
        )}

        {tab === "admin" && user?.role === "ADMIN" && (
          <AdminPanel
            events={events}
            allBookings={allBookings}
            stats={stats}
            onCreateEvent={handleCreateEvent}
            onUpdateEvent={handleUpdateEvent}
            onAddSeats={handleAddSeats}
            onDeleteEvent={handleDeleteEvent}
          />
        )}
      </main>
    </div>
  );
}

export default App;
