import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight, faCalendarDays, faCompass, faLocationDot, faRotateRight, faUsers } from '@fortawesome/free-solid-svg-icons';
import Banner from '../Components/All/Banner';
import { useAuth } from '../context/AuthContext';
import { bookingService, BookingFromAPI } from '../services/booking.service';
import tripCover from '../assets/images/hero2-bg.jpg';

type BookingFilter = 'all' | 'payment' | 'confirmed' | 'completed' | 'cancelled';
const filters: { id: BookingFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' }, { id: 'payment', label: 'Chờ thanh toán' },
  { id: 'confirmed', label: 'Đã xác nhận' }, { id: 'completed', label: 'Đã hoàn thành' },
  { id: 'cancelled', label: 'Đã hủy' },
];
const bookingLabels: Record<string, string> = {
  pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', completed: 'Đã hoàn thành', cancelled: 'Đã hủy',
};
const paymentLabels: Record<string, string> = {
  not_started: 'Chưa thanh toán', initiated: 'Đang tạo thanh toán', pending: 'Chờ thanh toán',
  succeeded: 'Đã thanh toán', failed: 'Thanh toán thất bại', cancelled: 'Đã hủy thanh toán',
  expired: 'Thanh toán hết hạn', review_required: 'Đang kiểm tra', refunded: 'Đã hoàn tiền',
  partially_refunded: 'Đã hoàn một phần',
};
const paymentMethodLabel: Record<string, string> = { payos: 'PayOS', vnpay: 'VNPay', momo: 'MoMo', bank: 'Chuyển khoản', later: 'Thanh toán sau' };
const dateLabel = (value?: string | Date) => {
  if (!value) return 'Chưa cập nhật';
  const date = typeof value === 'string' ? parseISO(value) : value;
  return isValid(date) ? format(date, 'dd MMM yyyy', { locale: vi }) : 'Chưa cập nhật';
};

function BookingRow({ booking, onPay, onCancel, paying, cancelling }: {
  booking: BookingFromAPI; onPay: (id: number) => void; onCancel: (id: number) => void; paying: boolean; cancelling: boolean;
}) {
  const bookStatus = String(booking.status || '').toLowerCase();
  const payStatus = String(booking.payment_status || 'not_started').toLowerCase();
  const canPay = bookStatus === 'pending' && booking.payment_method === 'payos' && payStatus !== 'succeeded';
  const canCancel = bookStatus === 'pending' && (booking.booking_type !== 'AI_TOUR' || !['initiated', 'pending', 'succeeded', 'review_required'].includes(payStatus));
  const tourPath = booking.ai_tour_quote?.tourId ? '/ai-tours/' + booking.ai_tour_quote.tourId : booking.tour?.tour_id ? '/trip/' + booking.tour.tour_id : '/destination';
  const confirmed = bookStatus === 'confirmed' || payStatus === 'succeeded';

  return <article className="grid gap-5 rounded-3xl border border-[#e5ece4] bg-white p-4 transition-colors hover:border-[#cfe2d0] sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-6 sm:p-5 lg:grid-cols-[220px_minmax(0,1fr)]">
    <Link to={tourPath} className="group relative block aspect-[1.55] overflow-hidden rounded-2xl bg-[#e8f2e8] sm:aspect-[1.15]">
      <img src={booking.tour?.main_image_url || tripCover} alt={booking.tour?.name || booking.ai_tour_quote?.tourTitle || 'Hình ảnh tour'} onError={(event) => { event.currentTarget.src = tripCover; }} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
    </Link>
    <div className="flex min-w-0 flex-col justify-between gap-5">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#68746b]">
          <span>Mã đặt tour <span className="font-semibold text-[#263d2e]">#{booking.booking_id}</span></span>
          <span className="hidden h-1 w-1 rounded-full bg-[#9ca69e] sm:block" />
          <span className={confirmed ? 'text-main' : bookStatus === 'cancelled' ? 'text-[#777]' : 'text-[#9a6a22]'}><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" />{(booking.booking_type === 'AI_TOUR' && confirmed ? 'Chờ xác nhận dịch vụ' : bookingLabels[bookStatus]) || booking.status || 'Đang xử lý'}</span>
        </div>
        <h2 className="mt-2 text-xl font-semibold leading-snug tracking-[-.02em] text-[#1f3026] sm:text-[22px]">{booking.tour?.name || booking.ai_tour_quote?.tourTitle || `Chuyến đi #${booking.booking_id}`}</h2>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#667168]">
          {booking.tour?.destination && <span className="inline-flex items-center gap-2"><FontAwesomeIcon icon={faLocationDot} className="text-[#518260]" />{booking.tour.destination}</span>}
          <span className="inline-flex items-center gap-2"><FontAwesomeIcon icon={faCalendarDays} className="text-[#518260]" />{dateLabel(booking.departure_date)}</span>
          {(booking.adults !== undefined || booking.children !== undefined) && <span className="inline-flex items-center gap-2"><FontAwesomeIcon icon={faUsers} className="text-[#518260]" />{(Number(booking.adults) || 0) + (Number(booking.children) || 0)} khách</span>}
        </div>
      </div>
      <div className="flex flex-col justify-between gap-4 border-t border-[#edf0ec] pt-4 sm:flex-row sm:items-end">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div><p className="text-[11px] uppercase tracking-[.12em] text-[#778178]">Thanh toán · {paymentMethodLabel[booking.payment_method] || 'Khác'}</p><p className={`mt-1 text-sm font-medium ${payStatus === 'succeeded' ? 'text-main' : payStatus === 'failed' ? 'text-[#a34c42]' : 'text-[#87662e]'}`}>{paymentLabels[payStatus] || 'Chưa thanh toán'}</p></div>
          <div><p className="text-[11px] uppercase tracking-[.12em] text-[#778178]">Tổng tiền</p><p className="mt-0.5 text-lg font-semibold tabular-nums text-[#25352b]">{Number(booking.total_price || 0).toLocaleString('vi-VN')} ₫</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCancel && <button type="button" onClick={() => onCancel(booking.booking_id)} disabled={cancelling} className="min-h-10 px-3 text-sm font-medium text-[#6d746e] transition hover:text-[#a34c42] disabled:opacity-50">{cancelling ? 'Đang hủy…' : 'Hủy đặt tour'}</button>}
          {canPay && <button type="button" onClick={() => onPay(booking.booking_id)} disabled={paying} className="min-h-10 rounded-xl bg-main px-4 text-sm font-semibold text-[#173e31] transition hover:bg-[#43a047] active:bg-[#388e3c] disabled:cursor-not-allowed disabled:opacity-55">{paying ? 'Đang kết nối…' : 'Thanh toán'}</button>}
          <Link to={tourPath} className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#388e3c] transition hover:bg-[#eef7ee] hover:text-[#2e7d32]">Chi tiết tour <FontAwesomeIcon icon={faArrowRight} className="text-xs" /></Link>
        </div>
      </div>
    </div>
  </article>;
}

export default function MyBookingsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<BookingFromAPI[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<BookingFilter>('all');
  const [payingId, setPayingId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true); setError('');
    try { setBookings(await bookingService.getMyBookings()); }
    catch (err: any) { setError(err?.message || 'Không thể tải danh sách chuyến đi. Vui lòng thử lại.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (authLoading) return; if (!user) { navigate('/login', { replace: true }); return; } void loadBookings(); }, [user, authLoading, navigate, loadBookings]);
  useEffect(() => {
    const waiting = bookings.some((b) => b.payment_method === 'payos' && b.status === 'pending' && ['not_started', 'initiated', 'pending', 'review_required'].includes(String(b.payment_status || 'not_started')));
    if (!user || !waiting) return;
    const timer = window.setInterval(async () => { try { setBookings(await bookingService.getMyBookings()); } catch { /* Keep the last verified list visible. */ } }, 15000);
    return () => window.clearInterval(timer);
  }, [user, bookings]);

  const visible = useMemo(() => bookings.filter((b) => {
    if (filter === 'payment') return b.status === 'pending' && b.payment_status !== 'succeeded';
    if (filter === 'confirmed') return b.status === 'confirmed' || b.payment_status === 'succeeded';
    if (filter === 'completed') return b.status === 'completed';
    if (filter === 'cancelled') return b.status === 'cancelled';
    return true;
  }), [bookings, filter]);
  const counts: Record<BookingFilter, number> = {
    all: bookings.length, payment: bookings.filter((b) => b.status === 'pending' && b.payment_status !== 'succeeded').length,
    confirmed: bookings.filter((b) => b.status === 'confirmed' || b.payment_status === 'succeeded').length,
    completed: bookings.filter((b) => b.status === 'completed').length, cancelled: bookings.filter((b) => b.status === 'cancelled').length,
  };
  const upcomingCount = bookings.filter((booking) => {
    const status = String(booking.status || '').toLowerCase();
    const departure = new Date(booking.departure_date).getTime();
    return status !== 'cancelled' && status !== 'completed' && Number.isFinite(departure) && departure >= new Date().setHours(0, 0, 0, 0);
  }).length;

  const handlePay = async (id: number) => { setPayingId(id); try { const payment = await bookingService.createPayOSPayment(id); window.location.assign(payment.checkoutUrl); } catch (err: any) { setError(err?.message || 'Không thể mở thanh toán PayOS. Vui lòng thử lại.'); } finally { setPayingId(null); } };
  const handleCancel = async (id: number) => {
    if (!window.confirm('Bạn muốn hủy đặt tour này?')) return;
    setCancellingId(id); setError('');
    try { await bookingService.cancelBooking(id); await loadBookings(); }
    catch (err: any) { setError(err?.message || 'Không thể hủy đặt tour. Vui lòng thử lại.'); }
    finally { setCancellingId(null); }
  };

  return <main className="min-h-[60vh] bg-[#f7faf6] pb-16 text-[#26352b]">
    <Banner text1="Tour đã đặt" text2="Trang chủ" link2="/" />
    <section className="mx-auto max-w-6xl px-5 pt-7 sm:px-8 sm:pt-9">
      <div className="mb-8 grid gap-6 rounded-3xl border border-[#dcebdc] bg-[#edf7ed] p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
        <div className="max-w-lg border-l-[3px] border-main pl-4">
          <p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#388e3c]">Hành trình của bạn</p>
          <h1 className="mt-2 font-sans text-2xl font-medium tracking-[-.025em] text-[#263b2b] sm:text-[28px]">Sẵn sàng cho chuyến đi tiếp theo?</h1>
          <p className="mt-2 text-sm leading-6 text-[#657568]">Theo dõi lịch khởi hành và những việc cần hoàn tất trước ngày đi.</p>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[#d6e6d6] sm:min-w-[390px]">
          <div className="px-3 sm:px-5"><p className="font-sans text-2xl font-semibold tabular-nums text-[#2e7d32]">{bookings.length}</p><p className="mt-1 text-xs leading-4 text-[#66776a]">Đặt tour</p></div>
          <div className="px-3 sm:px-5"><p className="font-sans text-2xl font-semibold tabular-nums text-[#2e7d32]">{counts.payment}</p><p className="mt-1 text-xs leading-4 text-[#66776a]">Chờ thanh toán</p></div>
          <div className="px-3 sm:px-5"><p className="font-sans text-2xl font-semibold tabular-nums text-[#2e7d32]">{upcomingCount}</p><p className="mt-1 text-xs leading-4 text-[#66776a]">Sắp khởi hành</p></div>
        </div>
      </div>
      <nav className="mb-7 flex gap-6 overflow-x-auto border-b border-[#e4e9e3]" aria-label="Khu vực tài khoản">
        <Link to="/my-bookings" aria-current="page" className="shrink-0 border-b-2 border-main pb-3 text-sm font-semibold text-[#388e3c]">Chuyến đi <span className="ml-1.5 text-xs font-medium text-[#819087]">{bookings.length}</span></Link>
        <Link to="/my-account" className="shrink-0 border-b-2 border-transparent pb-3 text-sm font-medium text-[#78827a] transition hover:text-[#388e3c]">Thông tin cá nhân</Link>
      </nav>
      {error && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 border-l-2 border-[#b3574e] bg-[#fbf2ef] px-4 py-3 text-sm text-[#8f4139]"><span>{error}</span><button onClick={() => void loadBookings()} className="inline-flex items-center gap-2 font-semibold"><FontAwesomeIcon icon={faRotateRight} /> Thử lại</button></div>}
      <div className="mb-6 flex gap-5 overflow-x-auto border-b border-[#e4e9e3]" role="tablist" aria-label="Lọc chuyến đi">
        {filters.map((item) => <button key={item.id} role="tab" aria-selected={filter === item.id} onClick={() => setFilter(item.id)} className={`shrink-0 border-b-2 pb-3 text-sm transition ${filter === item.id ? 'border-main font-semibold text-[#388e3c]' : 'border-transparent font-medium text-[#78827a] hover:text-[#388e3c]'}`}>{item.label}<span className="ml-1.5 text-xs text-[#89948b]">{counts[item.id]}</span></button>)}
      </div>
      {loading ? <div aria-label="Đang tải chuyến đi" className="divide-y divide-[#e5e9e3]">{[0, 1].map((item) => <div key={item} className="flex animate-pulse gap-5 py-6"><div className="aspect-[1.5] w-40 bg-[#e8ede7]" /><div className="flex-1 space-y-4 py-2"><div className="h-3 w-32 bg-[#e8ede7]" /><div className="h-6 w-2/3 bg-[#e8ede7]" /><div className="h-3 w-1/2 bg-[#edf0ec]" /></div></div>)}</div>
        : error && bookings.length === 0 ? <div className="py-14 text-center"><p className="font-sans text-2xl text-[#26352b]">Chưa thể tải chuyến đi</p><p className="mt-2 text-sm text-[#778178]">Kiểm tra kết nối rồi thử lại.</p><button onClick={() => void loadBookings()} className="mt-5 min-h-10 rounded-xl bg-main px-5 text-sm font-semibold text-[#173e31] hover:bg-[#43a047]">Thử lại</button></div>
        : visible.length === 0 ? <div className="py-14 text-center sm:py-20"><FontAwesomeIcon icon={faCompass} className="text-2xl text-main" /><h2 className="mt-4 font-sans text-2xl font-medium text-[#26352b]">{bookings.length ? 'Không có chuyến đi trong mục này' : 'Hành trình tiếp theo đang chờ bạn'}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#778178]">{bookings.length ? 'Chọn trạng thái khác để xem những đặt tour của bạn.' : 'Khám phá những vùng đất mới và tìm một chuyến đi vừa với mình.'}</p>{!bookings.length && <Link to="/destination" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#388e3c] transition hover:bg-[#eef7ee]">Khám phá tour <FontAwesomeIcon icon={faArrowRight} className="text-xs" /></Link>}</div>
        : <div className="space-y-4">{visible.map((booking) => <BookingRow key={booking.booking_id} booking={booking} onPay={handlePay} onCancel={handleCancel} paying={payingId === booking.booking_id} cancelling={cancellingId === booking.booking_id} />)}</div>}
    </section>
  </main>;
}
