export type UserRole = "USER" | "ADMIN";

export type EventCategory = "concert" | "conference" | "sports" | "theatre";

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface EventItem {
  id: number;
  code: string;
  title: string;
  description: string;
  venue: string;
  category: string;
  date: string;
  totalSeats: number;
  availableSeats: number;
  priceCents: number;
  createdAt: string;
}

export interface EventPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface BookingItem {
  id: number;
  referenceCode?: string;
  userId: number;
  eventId: number;
  seats: number;
  totalPriceCents: number;
  status: "CONFIRMED" | "CANCELLED";
  createdAt: string;
  event: EventItem;
  user?: User;
}

export interface BookingStats {
  totalEvents: number;
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  seatsSold: number;
  totalRevenueCents: number;
}
