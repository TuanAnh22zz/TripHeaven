import type { Tour } from '../../types/tour.types';
import { adminGet } from './admin-api';
import type { AdminBooking, DashboardData, Page } from './admin.types';

const localDayFormat = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

export function localDay(value: string | Date) {
  return localDayFormat.format(new Date(value));
}

export function firstDay(days: number) {
  const date = new Date(`${localDay(new Date())}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - (days - 1));
  return date.toISOString().slice(0, 10);
}

export async function listBookings(signal: AbortSignal, options?: { search?: string; status?: string; from?: string }) {
  const bookings = new Map<number, AdminBooking>();
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page++) {
    const result = await adminGet<Page<AdminBooking>>('/admin/bookings', {
      page, limit: 100, search: options?.search, status: options?.status,
    }, signal);
    for (const booking of result.items) {
      if (options?.from && localDay(booking.booking_date) < options.from) return [...bookings.values()];
      bookings.set(booking.booking_id, booking);
    }
    if (!result.items.length) break;
    totalPages = result.totalPages;
  }
  return [...bookings.values()];
}

export async function loadReport(days: number, signal: AbortSignal) {
  const [dashboard, bookings, tours] = await Promise.all([
    adminGet<DashboardData>('/admin/dashboard', undefined, signal),
    listBookings(signal, { from: firstDay(days) }),
    adminGet<Tour[]>('/tours/all', undefined, signal),
  ]);
  return { dashboard, bookings, tours };
}

function rank(items: Map<string, { label: string; total: number }>) {
  return [...items.values()].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'vi'));
}

function increment(map: Map<string, { label: string; total: number }>, key: string, label: string) {
  const existing = map.get(key);
  if (existing) existing.total++;
  else map.set(key, { label, total: 1 });
}

export function summarizeBookings(bookings: AdminBooking[], tours: Tour[]) {
  const destinationsByTour = new Map(tours.map((tour) => [tour.tour_id, tour.destinations || []]));
  const customers = new Map<string, { label: string; total: number }>();
  const destinations = new Map<string, { label: string; total: number }>();
  const months = new Map<string, { label: string; total: number }>();
  const statuses = { pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
  const monthFormat = new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

  for (const booking of bookings) {
    const key = booking.customer_email.trim().toLowerCase();
    if (key) increment(customers, key, booking.customer_name || booking.customer_email);
    const month = localDay(booking.booking_date).slice(0, 7);
    increment(months, month, monthFormat.format(new Date(`${month}-01T00:00:00Z`)));
    const places = destinationsByTour.get(booking.tour_id) || [];
    for (const place of places) increment(destinations, String(place.destination_id), place.name);
    if (Object.hasOwn(statuses, booking.status)) statuses[booking.status as keyof typeof statuses]++;
  }

  return { customers: rank(customers), destinations: rank(destinations), months: rank(months), statuses };
}
