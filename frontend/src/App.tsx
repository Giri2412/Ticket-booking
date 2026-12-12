import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { AdminPanel } from "./components/AdminPanel";
import { AuthPanel } from "./components/AuthPanel";
import { EventList } from "./components/EventList";
import { MyBookings } from "./components/MyBookings";
import type { BookingItem, EventItem, User } from "./types";

const TOKEN_STORAGE_KEY = "ticket_booking_token";

type Tab = "events" | "bookings" | "admin";

export function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>("events");
  const [search, setSearch] = useState("");
  const [events, setEvents] = useState<EventItem[]>([]);
  const [myBookings, setMyBookings] = useState<BookingItem[]>([]);
  const [allBookings, setAllBookings] = useState<BookingItem[]>([]);
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const loadEvents = useCallback(async (q: string) => {
    const res = await api.listEvents(q);
    setEvents(res.events);
  }, []);

  const loadUserWorkspace = useCallback(
    async (activeToken: string, activeUser: User) => {
      const mine = await api.myBookings(activeToken);
      setMyBookings(mine.bookings);
      if (activeUser.role === "ADMIN") {
        const all = await api.allBookings(activeToken);
        setAllBookings(all.bookings);
      } else {
        setAllBookings([]);
      }
    },
    []
  );

  useEffect(() => {
    loadEvents(search).catch((err) =>
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to load events",
      })
    );
  }, [loadEvents, search]);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setMyBookings([]);
      setAllBookings([]);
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

  async function handleBook(eventId: number, seats: number) {
    if (!token || !user) return;
    try {
      await api.createBooking(token, { eventId, seats });
      await Promise.all([loadEvents(search), loadUserWorkspace(token, user)]);
      setNotice({ kind: "success", text: `Booked ${seats} ticket(s)!` });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Booking failed",
      });
    }
  }

  async function handleCancelBooking(bookingId: number) {
    if (!token || !user) return;
    try {
      await api.cancelBooking(token, bookingId);
      await Promise.all([loadEvents(search), loadUserWorkspace(token, user)]);
      setNotice({ kind: "success", text: "Booking cancelled and seats restored." });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Cancellation failed",
      });
    }
  }

  async function handleCreateEvent(payload: {
    title: string;
    description: string;
    venue: string;
    date: string;
    totalSeats: number;
    priceCents: number;
  }) {
    if (!token) return;
    try {
      await api.createEvent(token, payload);
      await loadEvents(search);
      setNotice({ kind: "success", text: "Event published." });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not create event",
      });
    }
  }

  async function handleDeleteEvent(id: number) {
    if (!token) return;
    try {
      await api.deleteEvent(token, id);
      await loadEvents(search);
      setNotice({ kind: "success", text: "Event deleted." });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not delete event",
      });
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              Event Ticket Booking
            </h1>
            <p className="text-xs text-slate-400">
              Atomic seat reservations powered by Express & Prisma
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("events")}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                tab === "events"
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Events
            </button>

            {user && (
              <button
                type="button"
                onClick={() => setTab("bookings")}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  tab === "bookings"
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                My Bookings ({myBookings.length})
              </button>
            )}

            {user?.role === "ADMIN" && (
              <button
                type="button"
                onClick={() => setTab("admin")}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  tab === "admin"
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Admin
              </button>
            )}

            {user && (
              <div className="ml-2 flex items-center gap-3 border-l border-slate-800 pl-3 text-xs">
                <span className="text-slate-300">
                  {user.name}{" "}
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-emerald-400">
                    {user.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-md border border-slate-700 px-2.5 py-1 text-slate-300 hover:text-white"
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
            className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
              notice.kind === "success"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-300"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {!user && <AuthPanel onAuthenticated={handleAuthenticated} />}

        {tab === "events" && (
          <EventList
            events={events}
            search={search}
            onSearchChange={setSearch}
            isAuthenticated={Boolean(user)}
            onBook={handleBook}
          />
        )}

        {tab === "bookings" && user && (
          <MyBookings bookings={myBookings} onCancel={handleCancelBooking} />
        )}

        {tab === "admin" && user?.role === "ADMIN" && (
          <AdminPanel
            events={events}
            allBookings={allBookings}
            onCreateEvent={handleCreateEvent}
            onDeleteEvent={handleDeleteEvent}
          />
        )}
      </main>
    </div>
  );
}

export default App;
