export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminBooking {
  booking_id: number;
  booking_date: string;
  departure_date: string;
  adults: number;
  children: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  status: string;
  total_price: string | number;
  payment_method: string | null;
  payment_status: string | null;
  payment_id: number | null;
  booking_type?: 'SYSTEM_TOUR' | 'AI_TOUR';
  ai_tour_quote_id?: string | null;
  tour_id: number | null;
  tour_name: string | null;
}

export interface BookingDetail extends AdminBooking {
  note: string | null;
  user_id: number;
  payments: {
    payment_id: number;
    order_code: string;
    amount: string;
    currency: string;
    status: string;
    created_at: string;
    paid_at: string | null;
  }[];
}

export interface DashboardData {
  counts: { tours: number; customers: number; bookings: number; pending: number; confirmed: number; completed: number; cancelled: number };
  revenue: { day: string; amount: string; transactions: number }[];
  revenueTotal: string;
  transactions: number;
  recentBookings: AdminBooking[];
}
