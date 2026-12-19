import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminTable, count, date, ListState, matches, PageHeading, Pagination, SearchField, useLocalPage } from '../../components/AdminUI';
import { listBookings, localDay } from '../../services/admin-reporting';
import type { AdminBooking } from '../../services/admin.types';
import { useAdminResource } from '../../services/useAdminResource';

const load = (signal: AbortSignal) => listBookings(signal, { status: 'confirmed' });

function groupDepartures(bookings: AdminBooking[]) {
  const today = localDay(new Date());
  const departures = new Map<string, { tour: AdminBooking; orders: number; seats: number }>();
  for (const booking of bookings) {
    if (booking.departure_date < today) continue;
    const key = `${booking.departure_date}/${booking.tour_id}`;
    const party = booking.adults + booking.children;
    const departure = departures.get(key);
    if (departure) {
      departure.orders++;
      departure.seats += party;
    } else {
      departures.set(key, { tour: booking, orders: 1, seats: party });
    }
  }
  return [...departures.entries()].sort(([, left], [, right]) =>
    left.tour.departure_date.localeCompare(right.tour.departure_date) || (left.tour.tour_name || '').localeCompare(right.tour.tour_name || '', 'vi'));
}

export default function DepartureSchedule() {
  const [search, setSearch] = useState('');
  const { data, loading, error, reload } = useAdminResource(load);
  const departures = groupDepartures(data || []).filter(([, { tour }]) => matches(search, tour.tour_name, tour.tour_id));
  const list = useLocalPage(departures);

  return <>
    <PageHeading title="Lịch khởi hành" description="Tổng hợp ngày khởi hành và số khách từ các đơn đã xác nhận." actions={
      <Link className="admin-button" to="/admin/manage-bookings?status=confirmed">Xem đơn đã xác nhận</Link>
    } />
    <div className="admin-toolbar admin-data-toolbar"><SearchField value={search} onChange={(value) => { setSearch(value); list.reset(); }} placeholder="Tìm tên hoặc mã tour" /></div>
    <section className="admin-panel">
      {list.items.length ? <>
        <AdminTable label="Lịch khởi hành sắp tới" headings={['Ngày khởi hành', 'Tour', { label: 'Đơn đã xác nhận', numeric: true }, { label: 'Số khách đã đặt', numeric: true }]}>
          {list.items.map(([key, { tour, orders, seats }]) => <tr key={key}>
            <td className="admin-nowrap">{date(tour.departure_date)}</td>
            <td>{tour.tour_name ? <Link to={`/admin/tours/${tour.tour_id}`}>{tour.tour_name}</Link> : `Tour #${tour.tour_id}`}</td>
            <td className="admin-number">{count(orders)}</td><td className="admin-number">{count(seats)}</td>
          </tr>)}
        </AdminTable>
        <Pagination {...list.pagination} />
      </> : <ListState loading={loading} error={error} retry={reload} empty="Không có lịch khởi hành phù hợp." />}
    </section>
  </>;
}
