import { useCallback, type ReactNode } from 'react';
import { Link, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import {
  AdminTable, bookingLabels, date, Filter, ListState, money,
  PageHeading, Pagination, paymentLabels, SearchField, Status,
} from '../../components/AdminUI';
import { adminGet } from '../../services/admin-api';
import type { AdminBooking, BookingDetail, Page } from '../../services/admin.types';
import { useAdminResource } from '../../services/useAdminResource';

const bookingPath = '/admin/manage-bookings';
const aiBookingLabels = { ...bookingLabels, confirmed: 'Chờ xác nhận dịch vụ' };
const methods: Record<string, string> = { payos: 'PayOS', bank: 'Chuyển khoản', later: 'Thanh toán sau' };
const paymentOptions = Object.entries(paymentLabels);

function BookingList() {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') || '';
  const status = params.get('status') || '';
  const paymentStatus = params.get('payment') || '';
  const page = Math.max(1, Math.min(1_000_000, Math.trunc(Number(params.get('page')) || 1)));
  const load = useCallback((signal: AbortSignal) => adminGet<Page<AdminBooking>>('/admin/bookings', {
    search: search.replace(/^#/, ''), status, paymentStatus, page,
  }, signal), [search, status, paymentStatus, page]);
  const { data, loading, error, reload } = useAdminResource(load, 180);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: key === 'q' });
  }

  return <>
    <PageHeading title="Đặt tour" description="Theo dõi khách hàng, lịch khởi hành và tình trạng thanh toán." />
    <div className="admin-toolbar admin-data-toolbar">
        <SearchField value={search} onChange={(value) => update('q', value)} placeholder="Tìm mã booking, khách hàng hoặc tour" />
        <Filter label="Đặt tour" value={status} onChange={(value) => update('status', value)} options={Object.entries(bookingLabels)} allLabel="Tất cả trạng thái" />
        <Filter label="Thanh toán" value={paymentStatus} onChange={(value) => update('payment', value)} options={paymentOptions} allLabel="Tất cả trạng thái" />
        {params.size > 0 && <button type="button" className="admin-button" onClick={() => setParams({})}>Xóa bộ lọc</button>}
    </div>
    <section className="admin-panel">
      {data?.items.length ? <>
        <AdminTable label="Đơn đặt tour" headings={['Khách hàng', 'Tour', 'Ngày đặt', 'Khởi hành', { label: 'Khách', numeric: true }, 'Đặt tour', 'Thanh toán', { label: 'Tổng tiền', numeric: true }, 'Thao tác']}>
          {data.items.map((booking) => <tr key={booking.booking_id}>
            <td><Link to={{ pathname: `${bookingPath}/${booking.booking_id}`, search: params.toString() }}>{booking.customer_name}</Link>
              <span className="admin-cell-secondary">#{booking.booking_id} · {booking.customer_email}</span></td>
            <td>{booking.tour_name || '—'}{booking.booking_type === 'AI_TOUR' && <span className="admin-cell-secondary">Tour AI</span>}</td>
            <td className="admin-nowrap">{date(booking.booking_date)}</td>
            <td className="admin-nowrap">{date(booking.departure_date)}</td>
            <td className="admin-number">{booking.adults + booking.children}</td>
            <td><Status value={booking.status} labels={booking.booking_type === 'AI_TOUR' ? aiBookingLabels : bookingLabels} /></td>
            <td><Status value={booking.payment_status || 'unverified'} labels={paymentLabels} /></td>
            <td className="admin-number">{money(booking.total_price)}</td>
            <td><Link className="admin-button" to={{ pathname: `${bookingPath}/${booking.booking_id}`, search: params.toString() }} aria-label={`Chi tiết đơn #${booking.booking_id}`}>Chi tiết</Link></td>
          </tr>)}
        </AdminTable>
        <Pagination page={data.page} limit={data.limit} total={data.total} onChange={(value) => update('page', String(value))} />
      </> : <>
        <ListState loading={loading} error={error} retry={reload} empty="Không có đơn đặt tour phù hợp." />
        {data && page > 1 && <div className="admin-pagination"><button type="button" className="admin-button" onClick={() => update('page', '1')}>Về trang đầu</button></div>}
      </>}
    </section>
  </>;
}

function BookingDetails() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const load = useCallback((signal: AbortSignal) => adminGet<BookingDetail>(`/admin/bookings/${id}`, undefined, signal), [id]);
  const { data, loading, error, reload } = useAdminResource(load);

  return <>
    <PageHeading title={`Booking #${id}`} description={data?.tour_name || undefined} actions={
      <Link className="admin-button" to={{ pathname: bookingPath, search: params.toString() }}>Về danh sách</Link>
    } />
    {!data ? <div className="admin-panel"><ListState loading={loading} error={error} retry={reload} /></div> : <>
      <section className="admin-panel admin-booking-details" aria-label="Thông tin đơn đặt tour">
        <div>
          <span className="admin-muted">Người liên hệ</span>
          <h2 className="m-0 text-base font-semibold">{data.customer_name}</h2>
          <p className="m-0 break-words admin-muted">{data.customer_email} · {data.customer_phone}</p>
        </div>
        <dl className="admin-booking-fields">
          {([
            ['Tour', data.ai_tour_quote_id
              ? <Link to={`/admin/manage-ai-quotes?quote=${data.ai_tour_quote_id}`}>{data.tour_name || 'Báo giá tour AI'}</Link>
              : data.tour_id && data.tour_name ? <Link to={`/admin/tours/${data.tour_id}`}>{data.tour_name}</Link> : '—'],
            ['Ngày đặt', date(data.booking_date, true)],
            ['Khởi hành', date(data.departure_date)],
            ['Hành khách', `${data.adults} người lớn · ${data.children} trẻ em`],
            ['Trạng thái đặt tour', <Status value={data.status} labels={data.booking_type === 'AI_TOUR' ? aiBookingLabels : bookingLabels} />],
            ['Trạng thái PayOS', <Status value={data.payment_status || 'unverified'} labels={paymentLabels} />],
            ['Phương thức đặt', data.payment_method ? methods[data.payment_method] || data.payment_method : '—'],
            ['Tổng tiền', money(data.total_price)],
            ['Tài khoản đặt', `#${data.user_id}`],
            ['Ghi chú', data.note || '—'],
          ] satisfies [string, ReactNode][]).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </section>
      <section className="admin-panel">
        <header className="admin-panel-title"><h2>Giao dịch PayOS</h2></header>
        {data.payments.length ? <AdminTable label="Giao dịch của booking" headings={['Mã PayOS', { label: 'Số tiền', numeric: true }, 'Thanh toán', 'Ngày tạo', 'Ngày xác minh']}>
          {data.payments.map((payment) => <tr key={payment.payment_id}>
            <td><Link to={`/admin/manage-payments/${payment.payment_id}`}>{payment.order_code}</Link></td>
            <td className="admin-number">{money(payment.amount, payment.currency)}</td>
            <td><Status value={payment.status} labels={paymentLabels} /></td>
            <td>{date(payment.created_at, true)}</td><td>{date(payment.paid_at, true)}</td>
          </tr>)}
        </AdminTable> : <ListState empty="Đơn này chưa có giao dịch PayOS." />}
      </section>
    </>}
  </>;
}

export default function BookingManagement() {
  return <Routes>
    <Route index element={<BookingList />} />
    <Route path=":id" element={<BookingDetails />} />
    <Route path="*" element={<ListState error="Không tìm thấy trang đặt tour." />} />
  </Routes>;
}
