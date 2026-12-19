import { useEffect, useRef, useState } from 'react';
import { CChart } from '@coreui/react-chartjs';
import { bookingLabels, count, date, Filter, ListState, money, PageHeading } from '../../components/AdminUI';
import { loadReport, localDay, summarizeBookings } from '../../services/admin-reporting';
import { useAdminResource } from '../../services/useAdminResource';
import SummaryCards from './SummaryCards';

const load = (signal: AbortSignal) => loadReport(30, signal);
const periods = [['7', '7 ngày'], ['14', '14 ngày'], ['30', '30 ngày']] as const;
const bookingStatuses = Object.keys(bookingLabels) as (keyof typeof bookingLabels)[];

export default function Analytics() {
  const [period, setPeriod] = useState('30');
  const [hiddenStatuses, setHiddenStatuses] = useState<(keyof typeof bookingLabels)[]>([]);
  const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const { data, error, loading, reload } = useAdminResource(load);
  const report = useRef<HTMLDivElement>(null);
  const [palette, setPalette] = useState<{ primary: string; grid: string; muted: string; statuses: string[] }>();

  useEffect(() => {
    if (!report.current) return;
    const style = getComputedStyle(report.current);
    const token = (name: string) => style.getPropertyValue(`--admin-${name}`).trim();
    setPalette({
      primary: token('chart-primary'), grid: token('border'), muted: token('muted'),
      statuses: bookingStatuses.map((status) => token(`chart-${status}`)),
    });
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduceMotion(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const revenue = data?.dashboard.revenue.slice(-Number(period)) || [];
  const first = revenue[0]?.day;
  const last = revenue[revenue.length - 1]?.day;
  const bookings = data?.bookings.filter((booking) => first && last && localDay(booking.booking_date) >= first && localDay(booking.booking_date) <= last) || [];
  const stats = data && summarizeBookings(bookings, data.tours);
  const topPlaces = stats?.destinations.slice(0, 5) || [];
  const totalRevenue = revenue.reduce((sum, point) => sum + BigInt(point.amount), 0n);
  const totalPayments = revenue.reduce((sum, point) => sum + point.transactions, 0);
  const shownStatuses = bookingStatuses.filter((status) => !hiddenStatuses.includes(status));
  const visibleOrders = shownStatuses.reduce((total, status) => total + (stats?.statuses[status] || 0), 0);
  const baseOptions = {
    maintainAspectRatio: false,
    animation: reduceMotion ? false as const : { duration: 280 },
    plugins: { legend: { display: false } },
  };

  return <div ref={report}>
    <PageHeading title="Phân tích" description="Tổng hợp doanh thu, lượt đặt tour và điểm đến." actions={
      <Filter label="Khoảng thời gian" value={period} options={periods} onChange={setPeriod} />
    } />
    {!data || !stats || !palette ? <section className="admin-panel"><ListState loading={loading || (!palette && !error)} error={error} retry={reload} /></section> :
      <div className="admin-report-stack admin-analytics-content">
        <SummaryCards columns={3} compact items={[
          { label: 'Doanh thu PayOS', value: money(totalRevenue.toString()), note: `${count(totalPayments)} giao dịch đã xác minh` },
          { label: 'Đơn đặt tour', value: count(bookings.length), note: `${count(stats.statuses.cancelled)} đơn đã hủy trong kỳ` },
          { label: 'Tổng khách hàng', value: count(data.dashboard.counts.customers), note: 'Tài khoản khách hàng trên hệ thống' },
        ]} />
        <section className="admin-panel admin-chart-card">
          <h2>Diễn biến doanh thu</h2>
          <p>{date(first)} – {date(last)} · VND · Giờ Việt Nam</p>
          {totalPayments ? <div className="admin-chart-canvas"><CChart type="line" role="img" aria-label="Biểu đồ đường doanh thu PayOS theo ngày" data={{
            labels: revenue.map(({ day }) => day.slice(5).split('-').reverse().join('/')),
            datasets: [{ label: 'Doanh thu PayOS', data: revenue.map(({ amount }) => Number(amount)), borderColor: palette.primary, backgroundColor: palette.primary, tension: 0.32, pointRadius: 2, pointHoverRadius: 5, borderWidth: 3 }],
          }} options={{
            ...baseOptions,
            interaction: { mode: 'index', intersect: false },
            plugins: { ...baseOptions.plugins, tooltip: { callbacks: { label: ({ dataIndex }) => money(revenue[dataIndex].amount) } } },
            scales: {
              x: { grid: { color: palette.grid }, ticks: { color: palette.muted, maxTicksLimit: 9, maxRotation: 0 } },
              y: { beginAtZero: true, grid: { color: palette.grid }, ticks: { color: palette.muted, callback: (value) => count(Number(value)) } },
            },
          }} /></div> : <ListState empty="Chưa có giao dịch xác minh trong kỳ." />}
        </section>
        <div className="admin-chart-columns">
          <section className="admin-panel admin-chart-card">
            <h2>Trạng thái đơn đặt tour</h2><p>Theo ngày tạo đơn trong kỳ</p>
            {bookings.length ? <>
              {visibleOrders > 0 ? <div className="admin-chart-canvas"><CChart type="pie" role="img" aria-label="Biểu đồ tròn phân bố trạng thái đơn đặt tour" data={{
                labels: shownStatuses.map((status) => bookingLabels[status]),
                datasets: [{ data: shownStatuses.map((status) => stats.statuses[status]), backgroundColor: shownStatuses.map((status) => palette.statuses[bookingStatuses.indexOf(status)]), borderWidth: 0 }],
              }} options={baseOptions} /></div> : <div className="admin-chart-canvas admin-chart-no-match">
                <ListState empty="Các trạng thái đang chọn chưa có đơn." />
              </div>}
              <ul className="admin-chart-legend">
                {bookingStatuses.map((status, index) => {
                  const active = !hiddenStatuses.includes(status);
                  return <li key={status}><button className="admin-chart-toggle" type="button" aria-pressed={active}
                    onClick={() => setHiddenStatuses((current) => current.includes(status) ? current.filter((item) => item !== status) : [...current, status])}>
                    <span aria-hidden="true" style={{ backgroundColor: palette.statuses[index] }} />{bookingLabels[status]} · {count(stats.statuses[status])}
                  </button></li>;
                })}
              </ul>
            </> : <ListState empty="Chưa có đơn đặt trong kỳ." />}
          </section>
          <section className="admin-panel admin-chart-card">
            <h2>Điểm đến phổ biến</h2><p>Tối đa 5 điểm đến theo số đơn đặt tour trong kỳ</p>
            {topPlaces.length ? <div className="admin-chart-canvas"><CChart type="bar" role="img" aria-label="Biểu đồ cột số lượt đặt theo điểm đến" data={{
              labels: topPlaces.map(({ label }) => label),
              datasets: [{ label: 'Đơn đặt', data: topPlaces.map(({ total }) => total), backgroundColor: palette.primary, borderRadius: 6, maxBarThickness: 48 }],
            }} options={{
              ...baseOptions,
              scales: {
                x: { grid: { color: palette.grid }, ticks: { color: palette.muted, maxRotation: 25 } },
                y: { beginAtZero: true, grid: { color: palette.grid }, ticks: { color: palette.muted, precision: 0 } },
              },
            }} /></div> : <ListState empty="Chưa có dữ liệu điểm đến trong kỳ." />}
          </section>
        </div>
      </div>}
  </div>;
}
