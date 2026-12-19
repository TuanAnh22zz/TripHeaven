import { useState } from 'react';
import { Link } from 'react-router-dom';
import CIcon from '@coreui/icons-react';
import {
  cilCalendar, cilCalendarCheck, cilChartLine, cilLocationPin, cilPeople, cilReload, cilUserFollow, cilWallet,
} from '@coreui/icons';
import { AdminTable, bookingLabels, count, date, ListState, money, PageHeading, paymentLabels, Status } from '../../components/AdminUI';
import { loadReport, localDay, summarizeBookings } from '../../services/admin-reporting';
import { useAdminResource } from '../../services/useAdminResource';
import SummaryCards from './SummaryCards';

const load = (signal: AbortSignal) => loadReport(90, signal);
const recentFilters = [['all', 'Tất cả'], ['pending', 'Chờ xử lý'], ['confirmed', 'Đã xác nhận']] as const;
const orders = (value: bigint) => `${count(Number(value))} đơn`;
const currency = (value: bigint) => money(value.toString());

export default function Dashboard() {
  const [recentStatus, setRecentStatus] = useState<(typeof recentFilters)[number][0]>('all');
  const { data, error, loading, reload } = useAdminResource(load);
  const dashboard = data?.dashboard;
  const counts = dashboard?.counts;
  const insights = data && summarizeBookings(data.bookings, data.tours);
  const days = (dashboard?.revenue || []).slice(-14);
  const bookingsByDay = new Map(days.map(({ day }) => [day, { total: 0n, confirmed: 0n }]));
  for (const booking of data?.bookings || []) {
    const period = bookingsByDay.get(localDay(booking.booking_date));
    if (period) {
      period.total++;
      if (booking.status === 'confirmed') period.confirmed++;
    }
  }
  const revenueTrend = { days: days.map(({ day, amount }) => ({ day, value: BigInt(amount) })), format: currency };
  const bookingTrend = (field: 'total' | 'confirmed') => ({
    days: days.map(({ day }) => ({ day, value: bookingsByDay.get(day)?.[field] ?? 0n })),
    format: orders,
  });
  const recentBookings = dashboard?.recentBookings.filter((booking) => recentStatus === 'all' || booking.status === recentStatus) || [];

  return <>
    <PageHeading title="Tổng quan" description="Theo dõi hoạt động đặt tour và doanh thu. Xu hướng so sánh hai kỳ 7 ngày gần nhất." actions={
      <>
        <button type="button" className="admin-button" onClick={reload} disabled={loading} aria-busy={loading}>
          <CIcon icon={cilReload} className={loading ? 'admin-refresh-icon' : undefined} /> Làm mới
        </button>
        <Link to="/admin/analytics" className="admin-button admin-button-primary"><CIcon icon={cilChartLine} /> Xem phân tích</Link>
      </>
    } />
    {!data || !dashboard || !counts || !insights ? <div className="admin-panel"><ListState loading={loading} error={error} retry={reload} /></div> : <div className="admin-report-stack admin-dashboard-content">
      <SummaryCards items={[
        { label: 'Doanh thu PayOS', icon: cilWallet, trend: revenueTrend, value: money(dashboard.revenueTotal), note: <><strong>30 ngày gần nhất</strong>{count(dashboard.transactions)} giao dịch đã xác minh</> },
        { label: 'Tổng đơn đặt tour', icon: cilCalendar, trend: bookingTrend('total'), value: count(counts.bookings), note: <><strong>Đơn trên hệ thống</strong><Link to="/admin/manage-bookings?status=pending">{count(counts.pending)} đơn chờ xử lý</Link></> },
        { label: 'Đơn đã xác nhận', icon: cilCalendarCheck, trend: bookingTrend('confirmed'), value: count(counts.confirmed), note: <><strong>Trạng thái hiện tại</strong><Link to="/admin/manage-bookings?status=confirmed">Xem các đơn đã xác nhận</Link></> },
        { label: 'Tổng khách hàng', icon: cilPeople, value: count(counts.customers), note: <><strong>Tài khoản khách hàng</strong><Link to="/admin/manage-users?role=Customer">Xem danh sách khách hàng</Link></> },
      ]} />
      <section aria-labelledby="insight-title">
        <header className="admin-section-title"><h2 id="insight-title">Điểm nổi bật</h2><p>Từ các đơn đặt trong 90 ngày gần nhất.</p></header>
        <SummaryCards columns={3} items={[
          { label: 'Khách đặt nhiều nhất', icon: cilUserFollow, value: insights.customers[0]?.label || '—', note: insights.customers[0] ? <><strong>{count(insights.customers[0].total)} đơn đặt</strong>Nhóm theo email liên hệ.</> : 'Chưa có đơn để thống kê.' },
          { label: 'Điểm đến phổ biến nhất', icon: cilLocationPin, value: insights.destinations[0]?.label || '—', note: insights.destinations[0] ? <><strong>{count(insights.destinations[0].total)} đơn đặt</strong>Theo điểm đến gắn với tour.</> : 'Chưa có dữ liệu điểm đến.' },
          { label: 'Tháng có nhiều đơn nhất', icon: cilChartLine, value: insights.months[0]?.label || '—', note: insights.months[0] ? <><strong>{count(insights.months[0].total)} đơn đặt</strong>Theo ngày tạo đơn, giờ Việt Nam.</> : 'Chưa có đơn để thống kê.' },
        ]} />
      </section>
      <section className="admin-panel" aria-label="Đặt tour gần đây">
        <header className="admin-panel-title"><div><h2>Đặt tour gần đây</h2><p>{count(data.tours.filter((tour) => tour.status === 'active').length)} tour đang mở bán</p></div>
          <div className="admin-row-actions"><Link className="admin-button" to="/admin/departures">Lịch khởi hành</Link><Link className="admin-button" to="/admin/manage-bookings">Xem tất cả đơn</Link></div>
        </header>
        {dashboard.recentBookings.length > 0 && <div className="admin-recent-toolbar">
          <div className="admin-recent-filters" role="group" aria-label="Lọc đơn gần đây">
            {recentFilters.map(([key, label]) => <button key={key} type="button" aria-pressed={recentStatus === key}
              aria-controls="dashboard-recent-bookings" onClick={() => setRecentStatus(key)}>{label}</button>)}
          </div>
          <span role="status">{count(recentBookings.length)} / {count(dashboard.recentBookings.length)} đơn gần đây</span>
        </div>}
        <div id="dashboard-recent-bookings">
          {recentBookings.length ? <AdminTable label="Đặt tour gần đây" headings={['Khách hàng', 'Tour', 'Khởi hành', 'Đặt tour', 'Thanh toán', { label: 'Tổng tiền', numeric: true }]}>
            {recentBookings.map((booking) => <tr key={booking.booking_id}>
              <td><Link to={`/admin/manage-bookings/${booking.booking_id}`}>{booking.customer_name}</Link><span className="admin-cell-secondary">#{booking.booking_id}</span></td>
              <td>{booking.tour_name || '—'}</td><td className="admin-nowrap">{date(booking.departure_date)}</td>
              <td><Status value={booking.status} labels={bookingLabels} /></td>
              <td><Status value={booking.payment_status || 'unverified'} labels={paymentLabels} /></td>
              <td className="admin-number">{money(booking.total_price)}</td>
            </tr>)}
          </AdminTable> : <ListState empty={dashboard.recentBookings.length ? 'Không có đơn gần đây ở trạng thái này.' : 'Chưa có đơn đặt tour.'} />}
        </div>
      </section>
    </div>}
  </>;
}
