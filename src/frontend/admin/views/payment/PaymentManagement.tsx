import { useCallback, useState } from 'react';
import { Link, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import {
  AdminTable, bookingLabels, count, date, DetailGroup, Dialog, Filter, ListState,
  Metrics, money, Notice, PageHeading, Pagination, paymentLabels, SearchField, Status,
} from '../../components/AdminUI';
import { adminApi, adminGet } from '../../services/admin-api';
import type { AdminBooking, Page } from '../../services/admin.types';
import { errorMessage, useAdminResource } from '../../services/useAdminResource';

interface Payment {
  payment_id: number; booking_id: number; order_code: string; payment_link_id: string | null;
  amount: string; currency: string; refunded_amount: string; status: string;
  transaction_reference: string | null; description: string | null; checkout_url: string | null;
  qr_code: string | null; result_message: string | null; failure_reason: string | null;
  created_at: string; updated_at: string; paid_at: string | null; cancelled_at: string | null; expired_at: string | null;
  booking?: Pick<AdminBooking, 'status' | 'customer_name' | 'customer_email' | 'customer_phone' | 'departure_date'> & {
    tour?: { name: string };
    ai_tour_quote?: { tourTitle: string; tourId: string };
    user?: { first_name: string; last_name: string; email: string };
  };
  events?: { event_id: string; event_type: string; outcome: string; note: string | null; created_at: string; safe_data?: object }[];
}
interface PaymentStats { totalTransactions: number; succeededTransactions: number; pendingTransactions: number; failedTransactions: number }
const path = '/admin/manage-payments';
const bookingPath = '/admin/manage-bookings';
const statuses = Object.entries(paymentLabels).filter(([key]) => key !== 'unverified');
const eventLabels: Record<string, string> = { webhook: 'Webhook PayOS', reconciliation: 'Đối soát', payment_creation: 'Tạo giao dịch' };

function PaymentList() {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') || '';
  const status = params.get('status') || '';
  const sort = params.get('sort') || 'created_at';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const page = Math.max(1, Math.min(1_000_000, Math.trunc(Number(params.get('page')) || 1)));
  const load = useCallback((signal: AbortSignal) => adminGet<Page<Payment>>('/admin/payments', {
    page, limit: 15, search: search.replace(/^#/, ''), status, sort, from, to,
  }, signal), [page, search, status, sort, from, to]);
  const loadStats = useCallback((signal: AbortSignal) => adminGet<PaymentStats>('/admin/payments/statistics', undefined, signal), []);
  const { data, loading, error, reload } = useAdminResource(load, 200);
  const stats = useAdminResource(loadStats);
  const invalidRange = from && to && from > to;

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: key === 'q' });
  }
  return <>
    <PageHeading title="Thanh toán PayOS" description="Tra cứu giao dịch, trạng thái xác minh và lịch sử đối soát." actions={
      <button className="admin-button" type="button" disabled={loading} onClick={() => { reload(); stats.reload(); }}>Làm mới</button>
    } />
    {stats.data && <Metrics items={[
      { label: 'Tổng giao dịch', value: count(stats.data.totalTransactions) },
      { label: 'Đã thanh toán', value: count(stats.data.succeededTransactions) },
      { label: 'Đang chờ', value: count(stats.data.pendingTransactions) },
      { label: 'Thất bại / hết hạn', value: count(stats.data.failedTransactions) },
    ]} />}
    {stats.error && <Notice error>Không tải được số liệu tổng hợp thanh toán.</Notice>}
    <section className="admin-panel">
      <div className="admin-toolbar">
        <SearchField value={search} onChange={(value) => update('q', value)} placeholder="Tìm mã giao dịch, booking hoặc khách hàng" />
        <Filter label="Thanh toán" value={status} onChange={(value) => update('status', value)} options={statuses} allLabel="Tất cả trạng thái" />
        <Filter label="Sắp xếp" value={sort} onChange={(value) => update('sort', value)} options={[[ 'created_at', 'Mới nhất' ], [ 'amount', 'Số tiền cao nhất' ]]} />
        <label>Từ ngày<input className="admin-field" type="date" value={from} onChange={(event) => update('from', event.target.value)} /></label>
        <label>Đến ngày<input className="admin-field" type="date" value={to} onChange={(event) => update('to', event.target.value)} /></label>
        {params.size > 0 && <button type="button" className="admin-button" onClick={() => setParams({})}>Xóa bộ lọc</button>}
      </div>
      {invalidRange ? <ListState error="Ngày kết thúc phải từ ngày bắt đầu trở đi." /> : data?.items.length ? <>
        <AdminTable label="Giao dịch PayOS" headings={['Giao dịch', 'Booking / Khách hàng', { label: 'Số tiền', numeric: true }, 'Phương thức', 'Thanh toán', 'Đặt tour', 'Tạo lúc']}>
          {data.items.map((payment) => <tr key={payment.payment_id}>
            <td><Link to={{ pathname: `${path}/${payment.payment_id}`, search: params.toString() }}>{payment.order_code}</Link><span className="admin-cell-secondary">{payment.transaction_reference || 'Chưa có mã tham chiếu'}</span></td>
            <td><Link to={`${bookingPath}/${payment.booking_id}`}>#{payment.booking_id}</Link> {payment.booking?.customer_name}
              {(payment.booking?.tour?.name || payment.booking?.ai_tour_quote?.tourTitle) && <span className="admin-cell-secondary">{payment.booking?.tour?.name || payment.booking?.ai_tour_quote?.tourTitle}</span>}
            </td>
            <td className="admin-number">{money(payment.amount, payment.currency)}</td>
            <td>PayOS</td>
            <td><Status value={payment.status} labels={paymentLabels} /></td>
            <td><Status value={payment.booking?.status} labels={bookingLabels} /></td>
            <td className="admin-nowrap">{date(payment.created_at, true)}</td>
          </tr>)}
        </AdminTable>
        <Pagination page={data.page} total={data.total} limit={data.limit} onChange={(value) => update('page', String(value))} />
      </> : <>
        <ListState loading={loading} error={error} retry={reload} empty="Không có giao dịch phù hợp." />
        {data && page > 1 && <div className="admin-pagination"><button className="admin-button" type="button" onClick={() => update('page', '1')}>Về trang đầu</button></div>}
      </>}
    </section>
  </>;
}

function PaymentDetails() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const [reconciledPayment, setReconciledPayment] = useState<Payment>();
  const load = useCallback((signal: AbortSignal) => adminGet<Payment>(`/admin/payments/${id}`, undefined, signal), [id]);
  const { data, loading, error, reload } = useAdminResource(load);
  const payment = reconciledPayment?.payment_id === Number(id) ? reconciledPayment : data;

  async function reconcile() {
    if (!payment || busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const { data: result } = await adminApi.post<{ success: boolean; outcome: string; payment: Payment }>(`/admin/payments/${payment.payment_id}/reconcile`);
      setReconciledPayment(result.payment);
      setFeedback({ text: `Đã đối soát với PayOS. Trạng thái hiện tại: ${paymentLabels[result.payment.status as keyof typeof paymentLabels] || result.payment.status}.` });
      setConfirm(false);
    } catch (requestError) {
      setFeedback({ error: true, text: errorMessage(requestError, 'Không thể đối soát với PayOS.') });
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading title={payment ? `Giao dịch ${payment.order_code}` : 'Chi tiết giao dịch'} description="Xác minh giao dịch qua PayOS và tra cứu thông tin booking." actions={<>
      <Link to={{ pathname: path, search: params.toString() }} className="admin-button">Về danh sách</Link>
      <button type="button" className="admin-button admin-button-primary" disabled={!payment || busy} onClick={() => { setFeedback(undefined); setConfirm(true); }}>Đối soát với PayOS</button>
    </>} />
    {feedback && !confirm && <Notice error={feedback.error}>{feedback.text}</Notice>}
    {!payment ? <div className="admin-panel"><ListState loading={loading} error={error} retry={reload} /></div> : <>
      <div className="admin-detail-grid">
        <DetailGroup title="Giao dịch" fields={[
          ['Mã PayOS', payment.order_code], ['Mã tham chiếu', payment.transaction_reference], ['Mã liên kết PayOS', payment.payment_link_id],
          ['Phương thức', 'PayOS'], ['Số tiền', money(payment.amount, payment.currency)], ['Đã hoàn', money(payment.refunded_amount, payment.currency)],
          ['Thanh toán', <Status value={payment.status} labels={paymentLabels} />], ['Mô tả', payment.description],
        ]} />
        <DetailGroup title="Đặt tour" fields={[
          ['Mã booking', <Link to={`${bookingPath}/${payment.booking_id}`}>#{payment.booking_id}</Link>], ['Tour', payment.booking?.tour?.name || payment.booking?.ai_tour_quote?.tourTitle],
          ['Đặt tour', <Status value={payment.booking?.status} labels={bookingLabels} />], ['Khởi hành', date(payment.booking?.departure_date)],
          ['Khách hàng', payment.booking?.customer_name], ['Email', payment.booking?.customer_email], ['Điện thoại', payment.booking?.customer_phone],
        ]} />
        <DetailGroup title="Thời gian xử lý" fields={[
          ['Tạo lúc', date(payment.created_at, true)], ['Cập nhật', date(payment.updated_at, true)],
          ['Đã xác minh', date(payment.paid_at, true)], ['Đã hủy', date(payment.cancelled_at, true)], ['Hết hạn', date(payment.expired_at, true)],
          ['Kết quả', payment.result_message], ['Lý do lỗi', payment.failure_reason],
        ]} />
      </div>
      {(payment.checkout_url || payment.qr_code) && <details className="admin-panel admin-payment-payload">
        <summary>Thông tin liên kết thanh toán</summary>
        <dl><dt>ID nội bộ</dt><dd>{payment.payment_id}</dd><dt>URL thanh toán</dt><dd>{payment.checkout_url || '—'}</dd><dt>Dữ liệu QR</dt><dd>{payment.qr_code || '—'}</dd></dl>
      </details>}
      <section className="admin-panel">
        <header className="admin-panel-title"><h2>Lịch sử xử lý</h2></header>
        {payment.events?.length ? <AdminTable label="Lịch sử xử lý" headings={['Sự kiện', 'Kết quả', 'Thông tin', 'Thời gian']}>
          {payment.events.map((event) => <tr key={event.event_id}>
            <td>{eventLabels[event.event_type] || event.event_type}</td>
            <td><Status value={event.outcome} labels={paymentLabels} /></td>
            <td>{event.note || '—'}{event.safe_data && <details><summary>Dữ liệu sự kiện</summary><pre className="admin-event-data">{JSON.stringify(event.safe_data, null, 2)}</pre></details>}</td>
            <td className="admin-nowrap">{date(event.created_at, true)}</td>
          </tr>)}
        </AdminTable> : <ListState empty="Chưa có sự kiện xử lý được lưu." />}
      </section>
    </>}
    {confirm && <Dialog title="Đối soát với PayOS" onClose={() => { if (!busy) setConfirm(false); }}>
      {feedback?.error && <Notice error>{feedback.text}</Notice>}
      <p>Backend sẽ kiểm tra chữ ký, mã đơn và số tiền từ PayOS trước khi cập nhật giao dịch.</p>
      <div className="admin-form-actions">
        <button type="button" className="admin-button" disabled={busy} onClick={() => setConfirm(false)}>Hủy</button>
        <button type="button" className="admin-button admin-button-primary" disabled={busy} onClick={() => void reconcile()}>{busy ? 'Đang đối soát…' : 'Bắt đầu đối soát'}</button>
      </div>
    </Dialog>}
  </>;
}

export default function PaymentManagement() {
  return <Routes>
    <Route index element={<PaymentList />} />
    <Route path=":id" element={<PaymentDetails />} />
    <Route path="*" element={<ListState error="Không tìm thấy trang thanh toán." />} />
  </Routes>;
}
