import type { BookingItem, EventItem, User } from "./types";

const API_BASE = import.meta.env.VITE_API_URL ?? "";

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  register(payload: { name: string; email: string; password: string }) {
    return request<{ user: User; token: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  login(payload: { email: string; password: string }) {
    return request<{ user: User; token: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  me(token: string) {
    return request<{ user: User }>("/api/auth/me", {}, token);
  },
  listEvents(query?: string) {
    const qs = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
    return request<{ events: EventItem[] }>(`/api/events${qs}`);
  },
  createEvent(
    token: string,
    payload: {
      title: string;
      description: string;
      venue: string;
      date: string;
      totalSeats: number;
      priceCents: number;
    }
  ) {
    return request<{ event: EventItem }>(
      "/api/events",
      { method: "POST", body: JSON.stringify(payload) },
      token
    );
  },
  updateEvent(
    token: string,
    id: number,
    payload: Partial<{
      title: string;
      description: string;
      venue: string;
      date: string;
      totalSeats: number;
      priceCents: number;
    }>
  ) {
    return request<{ event: EventItem }>(
      `/api/events/${id}`,
      { method: "PUT", body: JSON.stringify(payload) },
      token
    );
  },
  deleteEvent(token: string, id: number) {
    return request<void>(`/api/events/${id}`, { method: "DELETE" }, token);
  },
  createBooking(token: string, payload: { eventId: number; seats: number }) {
    return request<{ booking: BookingItem }>(
      "/api/bookings",
      { method: "POST", body: JSON.stringify(payload) },
      token
    );
  },
  myBookings(token: string) {
    return request<{ bookings: BookingItem[] }>("/api/bookings/me", {}, token);
  },
  allBookings(token: string) {
    return request<{ bookings: BookingItem[] }>("/api/bookings", {}, token);
  },
  cancelBooking(token: string, id: number) {
    return request<{ booking: BookingItem }>(
      `/api/bookings/${id}/cancel`,
      { method: "PATCH" },
      token
    );
  },
};

export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}
