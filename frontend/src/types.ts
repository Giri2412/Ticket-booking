export type UserRole = "USER" | "ADMIN";

export type EventCategory = "concert" | "conference" | "sports" | "theatre";

export type PaymentMethod = "QR_UPI" | "UPI_ID" | "CARD";
export type CardBrand = "VISA" | "RUPAY" | "MASTERCARD";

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

export interface PaymentIntent {
  userId: number;
  eventId: number;
  tickets: number;
  subtotalCents: number;
  discountCents: number;
  finalAmountCents: number;
  couponCode: string | null;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  upiId?: string;
  upiUri: string;
  intentToken: string;
}

export interface CouponValidation {
  coupon: {
    code: string;
    discountType: "PERCENT" | "FIXED";
    value: number;
  };
  subtotalCents: number;
  discountCents: number;
  finalAmountCents: number;
}

export interface BookingItem {
  id: number;
  referenceCode?: string;
  userId: number;
  eventId: number;
  seats: number;
  totalPriceCents: number;
  discountCents?: number;
  couponCode?: string | null;
  paymentMethod?: string;
  paymentBrand?: string | null;
  paymentRef?: string | null;
  paymentStatus?: string;
  cardLast4?: string | null;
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
