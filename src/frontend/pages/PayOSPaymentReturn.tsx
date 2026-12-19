import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { bookingService } from '../services/booking.service';

export default function PayOSPaymentReturn() {
  const [searchParams] = useSearchParams();
  const orderCode = searchParams.get('orderCode') || '';
  const wasCancelled = searchParams.get('cancel') === 'true';
  const [status, setStatus] = useState<'checking' | 'pending' | 'succeeded' | 'failed' | 'cancelled' | 'expired' | 'review_required' | 'missing'>('checking');
  const [message, setMessage] = useState('Đang kiểm tra trạng thái thanh toán với máy chủ...');
  const [paymentInfo, setPaymentInfo] = useState<{ amount?: number; checkoutUrl?: string | null; bookingId?: number } | null>(null);

  useEffect(() => {
    if (!orderCode) {
      setStatus('missing');
      setMessage('Không tìm thấy mã giao dịch. Hãy kiểm tra trạng thái đơn trong mục đơn hàng.');
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let checking = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const checkStatus = async () => {
      if (cancelled || checking) return;
      checking = true;
      attempts += 1;
      try {
        const result = await bookingService.getPayOSPaymentStatus(orderCode);
        if (cancelled) return;
        setPaymentInfo(result);
        if (result.status === 'succeeded') {
          setStatus('succeeded');
          setMessage(result.bookingType === 'AI_TOUR'
            ? 'PayOS đã xác nhận thanh toán. TripHeaven sẽ cập nhật riêng khi các dịch vụ được nhà cung cấp xác nhận.'
            : 'PayOS đã xác nhận thanh toán. Đơn đặt tour của bạn đã được cập nhật.');
          if (timer) clearInterval(timer);
          return;
        }
        if (result.status === 'failed') {
          setStatus('failed');
          setMessage('Giao dịch chưa thành công. Bạn có thể thử lại trong mục đơn hàng.');
          if (timer) clearInterval(timer);
          return;
        }
        if (result.status === 'cancelled' || result.status === 'expired' || result.status === 'review_required') {
          setStatus(result.status);
          setMessage(result.status === 'review_required'
            ? 'Giao dịch cần được Trip Heaven kiểm tra. Đơn chưa được xác nhận; vui lòng liên hệ hỗ trợ.'
            : result.status === 'expired' ? 'Link thanh toán đã hết hạn. Hãy tạo link mới trong mục đơn hàng.' : 'Giao dịch đã bị hủy. Đơn vẫn chưa được xác nhận.');
          if (timer) clearInterval(timer);
          return;
        }
        setStatus('pending');
        setMessage(wasCancelled
          ? 'Bạn đã rời trang thanh toán. Đơn vẫn đang chờ; trạng thái sẽ tự kiểm tra lại.'
          : 'Đang chờ PayOS xác nhận. Trạng thái sẽ tự cập nhật khi máy chủ nhận được xác nhận.');
        if (attempts >= 60) {
          if (timer) clearInterval(timer);
          setMessage('Chưa nhận được xác nhận sau vài phút. Đơn vẫn được lưu; hãy kiểm tra lại trong mục đơn hàng hoặc liên hệ hỗ trợ.');
        }
      } catch {
        if (!cancelled) {
          setStatus('pending');
          setMessage('Chưa thể kiểm tra giao dịch lúc này. Hệ thống sẽ tự thử lại.');
        }
      } finally {
        checking = false;
      }
    };
    void checkStatus();
    timer = setInterval(() => void checkStatus(), 5000);
    return () => { cancelled = true; if (timer) clearInterval(timer); };
  }, [orderCode, wasCancelled]);

  const isSuccess = status === 'succeeded';
  return (
    <main className="min-h-[60vh] flex items-center justify-center px-5 py-20">
      <section className="w-full max-w-xl rounded-3xl bg-white p-8 text-center shadow-xl">
        <div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full text-3xl font-bold text-white ${isSuccess ? 'bg-[#4CAF50]' : status === 'failed' ? 'bg-red-500' : 'bg-amber-500'}`}>
          {isSuccess ? '✓' : status === 'failed' ? '!' : '…'}
        </div>
        <h1 className="mb-3 text-2xl font-bold text-slate-800">{isSuccess ? 'Thanh toán thành công' : status === 'failed' ? 'Thanh toán chưa thành công' : status === 'cancelled' ? 'Giao dịch đã hủy' : status === 'expired' ? 'Link thanh toán hết hạn' : status === 'review_required' ? 'Giao dịch đang được kiểm tra' : 'Đang xác nhận thanh toán'}</h1>
        <p className="mb-7 text-slate-600">{message}</p>
        {paymentInfo && <div className="mb-6 rounded-2xl bg-slate-50 p-4 text-left text-slate-700">
          <div className="flex justify-between gap-3"><span>Mã giao dịch</span><strong>{orderCode}</strong></div>
          {paymentInfo.bookingId && <div className="mt-2 flex justify-between gap-3"><span>Mã đặt tour</span><strong>#{paymentInfo.bookingId}</strong></div>}
          {paymentInfo.amount != null && <div className="mt-2 flex justify-between gap-3"><span>Số tiền</span><strong>{Number(paymentInfo.amount).toLocaleString('vi-VN')} ₫</strong></div>}
        </div>}
        <div className="flex flex-wrap justify-center gap-3">
          {status !== 'succeeded' && paymentInfo?.checkoutUrl && <a href={paymentInfo.checkoutUrl} target="_blank" rel="noreferrer" className="rounded-xl border border-[#4CAF50] px-6 py-3 font-semibold text-[#388E3C]">Mở lại trang QR PayOS</a>}
          <Link to="/my-bookings" className="rounded-xl bg-[#4CAF50] px-6 py-3 font-semibold text-white">Xem đơn hàng</Link>
          <Link to="/" className="rounded-xl border border-slate-200 px-6 py-3 font-semibold text-slate-700">Về trang chủ</Link>
        </div>
      </section>
    </main>
  );
}
