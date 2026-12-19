import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

export interface AdminListQuery {
  search?: string;
  status?: string;
  paymentStatus?: string;
  role?: string;
  page?: string;
  limit?: string;
}

const latestBookingPayment = `
  LEFT JOIN LATERAL (
    SELECT p.status, p.payment_id
    FROM payos_payment_transactions p
    WHERE p.booking_id = b.booking_id
    ORDER BY CASE
      WHEN p.status IN ('succeeded', 'refunded', 'partially_refunded') THEN 0
      WHEN p.status = 'review_required' THEN 1
      ELSE 2
    END, p.created_at DESC, p.payment_id DESC
    LIMIT 1
  ) payment ON TRUE`;

const bookingColumns = `
  b.booking_id, b.booking_date, b.departure_date, b.adults, b.children,
  b.customer_name, b.customer_email, b.customer_phone, b.status, b.total_price,
  b.payment_method, b.booking_type, b.tour_id, b.ai_tour_quote_id, COALESCE(t.name, q.tour_title) AS tour_name, payment.status AS payment_status,
  payment.payment_id`;

@Injectable()
export class AdminService {
  constructor(@InjectConnection() private readonly sequelize: Sequelize) {}

  async bookings(query: AdminListQuery) {
    const { page, limit, offset } = this.pagination(query);
    const search = this.search(query.search);
    const bind = {
      limit, offset, search,
      status: this.filter(query.status),
      paymentStatus: this.filter(query.paymentStatus),
    };
    const source = `FROM bookings b LEFT JOIN tours t ON t.tour_id = b.tour_id
      LEFT JOIN ai_tour_quotes q ON q.id = b.ai_tour_quote_id
      ${latestBookingPayment}
      WHERE ($status = '' OR b.status::text = $status)
        AND ($paymentStatus = '' OR COALESCE(payment.status, 'unverified') = $paymentStatus)
        AND ($search = '' OR b.booking_id::text ILIKE $search OR b.customer_name ILIKE $search
          OR b.customer_email ILIKE $search OR b.customer_phone ILIKE $search OR COALESCE(t.name, q.tour_title) ILIKE $search)`;

    const [result] = await this.sequelize.query<{ items: unknown[]; total: number }>(`
      WITH filtered AS (SELECT ${bookingColumns} ${source}),
      page_rows AS (
        SELECT * FROM filtered ORDER BY booking_date DESC, booking_id DESC LIMIT $limit OFFSET $offset
      )
      SELECT COALESCE((SELECT json_agg(page_rows ORDER BY booking_date DESC, booking_id DESC) FROM page_rows), '[]') AS items,
             (SELECT COUNT(*)::int FROM filtered) AS total
    `, { bind, type: QueryTypes.SELECT });
    return { ...result, page, limit, totalPages: Math.ceil(result.total / limit) };
  }

  async booking(id: number) {
    const [booking] = await this.sequelize.query(`
      SELECT ${bookingColumns}, b.note, b.user_id
      FROM bookings b LEFT JOIN tours t ON t.tour_id = b.tour_id
      LEFT JOIN ai_tour_quotes q ON q.id = b.ai_tour_quote_id
      ${latestBookingPayment}
      WHERE b.booking_id = $id
    `, { bind: { id }, type: QueryTypes.SELECT });
    if (!booking) throw new NotFoundException('Không tìm thấy đơn đặt tour.');
    const payments = await this.sequelize.query(`
      SELECT payment_id, order_code::text, amount::text, currency, status, created_at, paid_at
      FROM payos_payment_transactions WHERE booking_id = $id
      ORDER BY created_at DESC, payment_id DESC
    `, { bind: { id }, type: QueryTypes.SELECT });
    return { ...booking, payments };
  }

  async users(query: AdminListQuery) {
    const { page, limit, offset } = this.pagination(query);
    const [result] = await this.sequelize.query<{ items: unknown[]; total: number }>(`
      WITH filtered AS (
        SELECT user_id, username, first_name, last_name, email, phone, role, created_at
        FROM users
        WHERE ($role = '' OR role::text = $role)
          AND ($search = '' OR username ILIKE $search OR email ILIKE $search OR phone ILIKE $search
            OR concat_ws(' ', first_name, last_name) ILIKE $search
            OR concat_ws(' ', last_name, first_name) ILIKE $search)
      ),
      page_rows AS (
        SELECT * FROM filtered ORDER BY created_at DESC, user_id DESC LIMIT $limit OFFSET $offset
      )
      SELECT COALESCE((SELECT json_agg(page_rows ORDER BY created_at DESC, user_id DESC) FROM page_rows), '[]') AS items,
             (SELECT COUNT(*)::int FROM filtered) AS total
    `, { bind: { role: this.filter(query.role), search: this.search(query.search), limit, offset }, type: QueryTypes.SELECT });
    return { ...result, page, limit, totalPages: Math.ceil(result.total / limit) };
  }

  async dashboard() {
    const [[counts], revenue, recentBookings] = await Promise.all([
      this.sequelize.query(`
        SELECT (SELECT count(*)::int FROM tours) AS tours,
               (SELECT count(*)::int FROM users WHERE role::text = 'Customer') AS customers,
               count(*)::int AS bookings,
               count(*) FILTER (WHERE status = 'pending')::int AS pending,
               count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
               count(*) FILTER (WHERE status = 'completed')::int AS completed,
               count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled
        FROM bookings
      `, { type: QueryTypes.SELECT }),
      this.sequelize.query<{ day: string; amount: string; transactions: number }>(`
        WITH local_clock AS (
          SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today
        ), verified AS (
          SELECT DISTINCT ON (CASE WHEN NULLIF(btrim(transaction_reference), '') IS NULL
            THEN 'order:' || order_code::text ELSE 'ref:' || btrim(transaction_reference) END)
            amount, paid_at
          FROM payos_payment_transactions p
          WHERE p.status = 'succeeded' AND p.paid_at IS NOT NULL AND p.currency = 'VND'
            AND EXISTS (SELECT 1 FROM bookings b WHERE b.booking_id = p.booking_id AND b.status <> 'pending')
          ORDER BY CASE WHEN NULLIF(btrim(transaction_reference), '') IS NULL
            THEN 'order:' || order_code::text ELSE 'ref:' || btrim(transaction_reference) END,
            paid_at, payment_id
        ), amounts AS (
          SELECT (paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
            sum(amount) AS amount, count(*)::int AS transactions
          FROM verified CROSS JOIN local_clock
          WHERE paid_at >= (today - 29)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
            AND paid_at <= CURRENT_TIMESTAMP
          GROUP BY 1
        )
        SELECT (today - series.day_offset)::text AS day,
          COALESCE(amounts.amount, 0)::text AS amount, COALESCE(amounts.transactions, 0) AS transactions
        FROM local_clock CROSS JOIN generate_series(0, 29) AS series(day_offset)
        LEFT JOIN amounts ON amounts.day = today - series.day_offset
        ORDER BY today - series.day_offset
      `, { type: QueryTypes.SELECT }),
      this.sequelize.query(`
        SELECT ${bookingColumns}
        FROM (SELECT * FROM bookings ORDER BY booking_date DESC, booking_id DESC LIMIT 6) b
        LEFT JOIN tours t ON t.tour_id = b.tour_id
      LEFT JOIN ai_tour_quotes q ON q.id = b.ai_tour_quote_id
        ${latestBookingPayment}
        ORDER BY b.booking_date DESC, b.booking_id DESC
      `, { type: QueryTypes.SELECT }),
    ]);
    return {
      counts,
      revenue,
      revenueTotal: revenue.reduce((sum, row) => sum + BigInt(row.amount), 0n).toString(),
      transactions: revenue.reduce((sum, row) => sum + row.transactions, 0),
      recentBookings,
    };
  }

  private pagination(query: AdminListQuery) {
    const page = Math.min(1_000_000, Math.max(1, Math.trunc(Number(query.page) || 1)));
    const limit = Math.min(100, Math.max(1, Math.trunc(Number(query.limit) || 15)));
    return { page, limit, offset: (page - 1) * limit };
  }

  private filter(value: unknown) {
    return typeof value === 'string' ? value.trim().slice(0, 100) : '';
  }

  private search(value: unknown) {
    const term = this.filter(value);
    return term ? `%${term.replace(/[\\%_]/g, '\\$&')}%` : '';
  }
}
