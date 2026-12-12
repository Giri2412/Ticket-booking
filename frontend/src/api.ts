import type {
  BookingItem,
  BookingStats,
  CouponValidation,
  EventItem,
  EventPagination,
  PaymentIntent,
  PaymentMethod,
  User,
} from "./types";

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

export interface EventSearchParams {
  q?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: number;
  maxPrice?: number;
  availableOnly?: boolean;
  sort?: "date_asc" | "price_asc" | "price_desc";
  page?: number;
  limit?: number;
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
  searchEvents(params?: EventSearchParams) {
    const searchParams = new URLSearchParams();
    if (params?.q?.trim()) searchParams.set("q", params.q.trim());
    if (params?.category?.trim())
      searchParams.set("category", params.category.trim());
    if (params?.from) searchParams.set("from", params.from);
    if (params?.to) searchParams.set("to", params.to);
    if (params?.minPrice !== undefined)
      searchParams.set("minPrice", String(params.minPrice));
    if (params?.maxPrice !== undefined)
      searchParams.set("maxPrice", String(params.maxPrice));
    if (params?.availableOnly) searchParams.set("availableOnly", "true");
    if (params?.sort) searchParams.set("sort", params.sort);
    if (params?.page) searchParams.set("page", String(params.page));
    if (params?.limit) searchParams.set("limit", String(params.limit));
    const qs = searchParams.toString();
    return request<{ events: EventItem[]; pagination: EventPagination }>(
      `/api/events/search${qs ? `?${qs}` : ""}`
    );
  },
  createEvent(
    token: string,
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
      code: string;
      title: string;
      description: string;
      venue: string;
      category: string;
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
  addSeats(token: string, id: number, seats: number) {
    return request<{ event: EventItem }>(
      `/api/events/${id}/add-seats`,
      { method: "POST", body: JSON.stringify({ seats }) },
      token
    );
  },
  deleteEvent(token: string, id: number) {
    return request<void>(`/api/events/${id}`, { method: "DELETE" }, token);
  },
  validateCoupon(
    token: string,
    payload: { code: string; eventId: number; tickets: number }
  ) {
    return request<CouponValidation>(
      "/api/coupons/validate",
      { method: "POST", body: JSON.stringify(payload) },
      token
    );
  },
  createPaymentIntent(
    token: string,
    payload: {
      eventId: number;
      tickets: number;
      paymentMethod: PaymentMethod;
      couponCode?: string;
      upiId?: string;
    }
  ) {
    return request<{ intent: PaymentIntent }>(
      "/api/payments/create-intent",
      { method: "POST", body: JSON.stringify(payload) },
      token
    );
  },
  bookEvent(
    token: string,
    eventId: number,
    payload: {
      tickets: number;
      intentToken?: string;
      upiId?: string;
      card?: {
        holderName: string;
        number: string;
        expiry: string;
        cvv: string;
      };
    }
  ) {
    return request<{ booking: BookingItem }>(
      `/api/events/${eventId}/book`,
      { method: "POST", body: JSON.stringify(payload) },
      token
    );
  },
  myBookings(token: string) {
    return request<{ bookings: BookingItem[] }>("/api/bookings/me", {}, token);
  },
  bookingStats(token: string) {
    return request<{ stats: BookingStats }>("/api/bookings/stats", {}, token);
  },
  allBookings(token: string) {
    return request<{ bookings: BookingItem[] }>("/api/bookings", {}, token);
  },
  cancelBooking(token: string, id: number) {
    return request<{ booking: BookingItem }>(
      `/api/bookings/${id}/cancel`,
      { method: "POST" },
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
