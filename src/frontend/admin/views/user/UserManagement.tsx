import { useCallback } from 'react';
import { Link, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import {
  AdminTable, bookingLabels, count, date, Filter, ListState, money, PageHeading, Pagination, SearchField, Status, useLocalPage,
} from '../../components/AdminUI';
import { adminGet } from '../../services/admin-api';
import { listBookings } from '../../services/admin-reporting';
import type { Page } from '../../services/admin.types';
import { useAdminResource } from '../../services/useAdminResource';
import SummaryCards from '../dashboard/SummaryCards';

interface AdminUser {
  user_id: number;
  username: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  phone: string | null;
  role: string | null;
  created_at: string;
}

const usersPath = '/admin/manage-users';
const roles = { Admin: 'Quản trị viên', Customer: 'Khách hàng' };
const fullName = (user: AdminUser) => [user.last_name, user.first_name].filter(Boolean).join(' ') || user.username;

function UserList() {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') || '';
  const role = params.get('role') || '';
  const page = Math.max(1, Math.min(1_000_000, Math.trunc(Number(params.get('page')) || 1)));
  const load = useCallback((signal: AbortSignal) => adminGet<Page<AdminUser>>('/admin/users', { search, role, page }, signal), [search, role, page]);
  const { data, loading, error, reload } = useAdminResource(load, 180);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: key === 'q' });
  }

  return <>
    <PageHeading title="Khách hàng" description="Tra cứu hồ sơ, tài khoản và đơn đặt theo email liên hệ." />
    <div className="admin-toolbar admin-data-toolbar">
      <SearchField value={search} onChange={(value) => update('q', value)} placeholder="Tìm tên, tài khoản, email hoặc điện thoại" />
      <Filter label="Vai trò" value={role} onChange={(value) => update('role', value)} options={Object.entries(roles)} allLabel="Tất cả vai trò" />
      {params.size > 0 && <button className="admin-button" type="button" onClick={() => setParams({})}>Xóa bộ lọc</button>}
    </div>
    <section className="admin-panel">
      {data?.items.length ? <>
        <AdminTable label="Tài khoản" headings={['Khách hàng', 'Email', 'Điện thoại', 'Vai trò', 'Ngày tạo', 'Thao tác']}>
          {data.items.map((user) => {
            const to = { pathname: `${usersPath}/tai-khoan-${encodeURIComponent(user.username)}`, search: params.toString() };
            return <tr key={user.user_id}>
              <td><Link to={to}>{fullName(user)}</Link><span className="admin-cell-secondary">@{user.username}</span></td>
              <td>{user.email}</td><td className="admin-nowrap">{user.phone || '—'}</td>
              <td><Status value={user.role} labels={roles} /></td><td className="admin-nowrap">{date(user.created_at)}</td>
              <td><Link to={to} className="admin-button" aria-label={`Xem hồ sơ ${fullName(user)}`}>Chi tiết</Link></td>
            </tr>;
          })}
        </AdminTable>
        <Pagination page={data.page} limit={data.limit} total={data.total} onChange={(value) => update('page', String(value))} />
      </> : <>
        <ListState loading={loading} error={error} retry={reload} empty="Không có tài khoản phù hợp." />
        {data && page > 1 && <div className="admin-pagination"><button className="admin-button" type="button" onClick={() => update('page', '1')}>Về trang đầu</button></div>}
      </>}
    </section>
  </>;
}

async function findUser(username: string, signal: AbortSignal) {
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page++) {
    const result = await adminGet<Page<AdminUser>>('/admin/users', { search: username, limit: 100, page }, signal);
    const user = result.items.find((item) => item.username === username);
    if (user) return user;
    totalPages = result.totalPages;
  }
  return null;
}

function UserDetails() {
  const { account = '' } = useParams();
  const [params] = useSearchParams();
  const load = useCallback(async (signal: AbortSignal) => {
    if (!account.startsWith('tai-khoan-')) return null;
    const user = await findUser(account.slice('tai-khoan-'.length), signal);
    if (!user) return null;
    const email = user.email.trim().toLowerCase();
    const contacts = email ? await listBookings(signal, { search: email }) : [];
    return { user, bookings: contacts.filter((booking) => booking.customer_email.trim().toLowerCase() === email) };
  }, [account]);
  const { data, loading, error, reload } = useAdminResource(load);
  const list = useLocalPage(data?.bookings || []);
  const orderValue = data?.bookings.reduce((sum, booking) =>
    booking.status === 'cancelled' ? sum : sum + BigInt(String(booking.total_price).split('.')[0]), 0n);

  return <>
    <PageHeading title={data ? fullName(data.user) : 'Thông tin tài khoản'} description={data ? `@${data.user.username} · Tạo ngày ${date(data.user.created_at)}` : undefined}
      actions={<Link className="admin-button" to={{ pathname: usersPath, search: params.toString() }}>Về danh sách</Link>} />
    {!data ? <section className="admin-panel"><ListState loading={loading} error={error} retry={reload} empty="Không tìm thấy tài khoản." /></section> :
      <div className="admin-report-stack">
        <SummaryCards compact items={[
          { label: 'Email', value: data.user.email },
          { label: 'Điện thoại', value: data.user.phone || '—' },
          { label: 'Đơn theo email', value: count(data.bookings.length) },
          { label: 'Giá trị đơn chưa hủy', value: money(orderValue?.toString()) },
        ]} />
        <section className="admin-panel">
          <header className="admin-panel-title">
            <div><h2>Đơn đặt theo email liên hệ</h2><p>Những đơn dùng địa chỉ email trên hồ sơ này.</p></div>
            <Status value={data.user.role} labels={roles} />
          </header>
          {list.items.length ? <>
            <AdminTable label="Đơn đặt theo email liên hệ" headings={['Tour', 'Ngày đặt', 'Khởi hành', 'Trạng thái', { label: 'Giá trị đơn', numeric: true }]}>
              {list.items.map((booking) => <tr key={booking.booking_id}>
                <td><Link to={`/admin/manage-bookings/${booking.booking_id}`}>{booking.tour_name || `Booking #${booking.booking_id}`}</Link>
                  <span className="admin-cell-secondary">#{booking.booking_id}</span></td>
                <td className="admin-nowrap">{date(booking.booking_date)}</td><td className="admin-nowrap">{date(booking.departure_date)}</td>
                <td><Status value={booking.status} labels={bookingLabels} /></td><td className="admin-number">{money(booking.total_price)}</td>
              </tr>)}
            </AdminTable>
            <Pagination {...list.pagination} />
          </> : <ListState empty="Chưa có đơn nào dùng email liên hệ này." />}
        </section>
      </div>}
  </>;
}

export default function UserManagement() {
  return <Routes>
    <Route index element={<UserList />} />
    <Route path=":account" element={<UserDetails />} />
    <Route path="*" element={<ListState error="Không tìm thấy trang khách hàng." />} />
  </Routes>;
}
