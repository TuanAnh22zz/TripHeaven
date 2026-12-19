// src/frontend/Components/tour/PopupBooking.tsx

import React, { useState, useMemo } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCalendarDays,
  faUsers,
  faArrowRight,
  faChevronLeft,
  faPlus,
  faMinus,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { DayPicker } from 'react-day-picker';
import { format, addDays, startOfDay, getDaysInMonth } from 'date-fns';
import { vi } from 'date-fns/locale';
import 'react-day-picker/style.css';

import { Tour } from 'src/frontend/types/tour.types';
import { PriceOption } from 'src/frontend/types/price-option.types';
import { useNavigate } from 'react-router-dom';
import { getDiscountedPrice, normalizeDiscountPercent } from '../../utils/price';

// *** CẬP NHẬT CSS SANG MÀU XANH LÁ CÂY VÀ HIỆU ỨNG CHỌN MỚI ***
const calendarCSS = `
  .booking-calendar .rdp-root {
    --rdp-accent-color: #4CAF50;
    --rdp-accent-background-color: #e8f5e9;
    --rdp-day-width: 42px;
    --rdp-day-height: 42px;
    margin: 0 auto;
  }
  .booking-calendar .rdp-caption_label { font-size: 1rem; font-weight: 700; color: #1f2937; }
  .booking-calendar .rdp-weekday { color: #6b7280; font-size: .75rem; font-weight: 600; }
  .booking-calendar .rdp-day_button { border-radius: 12px; font-size: .9rem; transition: background-color .15s, color .15s; }
  .booking-calendar .rdp-day_button:hover:not(:disabled) { background: #e8f5e9; color: #2e7d32; }
  .booking-calendar .rdp-selected .rdp-day_button { background: #4CAF50; color: white; font-weight: 700; }
  .booking-calendar .rdp-today:not(.rdp-selected) .rdp-day_button { color: #2e7d32; font-weight: 700; box-shadow: inset 0 0 0 1px #81c784; }
  .booking-calendar .rdp-disabled .rdp-day_button { color: #cbd5e1; text-decoration: line-through; }
`;

// Mở rộng kiểu Tour để bao gồm price_options
interface TourWithPriceOptions extends Tour {
  price_options?: PriceOption[];
}

interface PopupBookingProps {
  tour: TourWithPriceOptions;
  onClose: () => void;
}

const PopupBooking: React.FC<PopupBookingProps> = ({ tour, onClose }) => {
  const navigate = useNavigate(); 

  const [step, setStep] = useState<1 | 2>(1);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);

  const durationDays = Number(tour.duration_days) || 1;
  const today = startOfDay(new Date());

  // LOGIC CHÍNH: TÍNH CÁC NGÀY KHỞI HÀNH HỢP LỆ
  const validDepartureDates = useMemo(() => {
    const limit = addDays(today, 365);
    const dates: Date[] = [];

    let current = new Date(today);
    current.setDate(1); // Bắt đầu từ ngày 1

    while (current <= limit) {
      const dayOfMonth = current.getDate();
      const daysInMonth = getDaysInMonth(current);

      const lastDayOfTour = dayOfMonth + durationDays - 1;

      // Chỉ thêm nếu: là ngày cố định + tour kết thúc trong tháng
      if ((dayOfMonth - 1) % durationDays === 0 && lastDayOfTour <= daysInMonth) {
        if (current >= today) {
          dates.push(new Date(current));
        }
      }

      current = addDays(current, 1);
    }

    return dates;
  }, [durationDays]);

  // Hàm kiểm tra ngày có được phép chọn không
  const isDateSelectable = (date: Date): boolean => {
    return validDepartureDates.some(d =>
      d.getFullYear() === date.getFullYear() &&
      d.getMonth() === date.getMonth() &&
      d.getDate() === date.getDate()
    );
  };

  // Giá
  const adultPriceOpt = tour.price_options?.find(opt =>
    /người lớn|adult/i.test(opt.option_name)
  ) ?? tour.price_options?.[0];
  const childPriceOpt = tour.price_options?.find(opt =>
    /trẻ em|child/i.test(opt.option_name)
  );

  const adultBasePrice = Number(adultPriceOpt?.price ?? tour.price ?? 0);
  const adultDiscount = normalizeDiscountPercent(tour.discount_percent);
  const adultPrice = getDiscountedPrice(adultBasePrice, adultDiscount);
  const childBasePrice = childPriceOpt
    ? Number(childPriceOpt.price)
    : Math.round(adultPrice * 0.7);
  const childDiscount = childPriceOpt
    ? normalizeDiscountPercent(tour.discount_percent)
    : 0;
  const childPrice = childPriceOpt
    ? getDiscountedPrice(childBasePrice, childDiscount)
    : childBasePrice;
  const originalTotal = adults * adultBasePrice + children * childBasePrice;
  const total = adults * adultPrice + children * childPrice;
  const totalSavings = originalTotal - total;

  const handleProceedToBooking = () => {
    if (!selectedDate) return; // Không cần thiết ở bước 2, nhưng là biện pháp an toàn

    onClose(); // Đóng popup

    navigate('/booking', { state: {
        // TRUYỀN DỮ LIỆU ĐẦY ĐỦ CHO TRANG BOOKING.tsx
        tour: {
            tour_id: tour.tour_id,
            name: tour.name,
            duration_days: tour.duration_days,
            price: tour.price, // Giá cơ bản
            discount_percent: tour.discount_percent,
            price_options: tour.price_options, // Giá chi tiết (nếu có)
        },
        selectedDate: format(selectedDate, 'yyyy-MM-dd'), // Ngày khởi hành (chuỗi ISO)
        adults: adults,
        children: children,
        total: total, // Tổng tiền đã tính
    }});
  }

  const handleNext = () => {
    if (!selectedDate) {
      alert('Vui lòng chọn ngày khởi hành!');
      return;
    }
    setStep(2);
  };

  const handleBack = () => setStep(1);

  const mainColorClass = 'text-[#4CAF50]';

  return (
    <>
      <style>{calendarCSS}</style>

      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6">
        <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

        <div className="relative z-10 max-h-[94vh] w-full max-w-6xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ đặt tour"
            className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-lg text-gray-500 shadow-sm transition hover:bg-gray-100 hover:text-gray-900 sm:right-5 sm:top-5"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>

          <div className="flex flex-col lg:min-h-[680px] lg:flex-row">
            {/* TRÁI */}
            <div className="w-full p-5 sm:p-8 lg:w-3/5 lg:p-10">
              <div className="mb-8 flex items-center justify-center gap-3 sm:gap-5">
                <div className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold transition sm:gap-3 sm:px-4 sm:text-sm ${step === 1 ? 'bg-green-50 text-[#388e3c]' : 'text-gray-400'}`}>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${step === 1 ? 'bg-[#4CAF50] text-white' : 'bg-gray-100 text-gray-400'}`}>
                    <FontAwesomeIcon icon={faCalendarDays} />
                  </span>
                  <span>Ngày khởi hành</span>
                </div>
                <div className="h-px w-6 bg-gray-200 sm:w-12" />
                <div className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold transition sm:gap-3 sm:px-4 sm:text-sm ${step === 2 ? 'bg-green-50 text-[#388e3c]' : 'text-gray-400'}`}>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${step === 2 ? 'bg-[#4CAF50] text-white' : 'bg-gray-100 text-gray-400'}`}>
                    <FontAwesomeIcon icon={faUsers} />
                  </span>
                  <span>Số lượng khách</span>
                </div>
              </div>

              {/* BƯỚC 1 */}
              {step === 1 && (
                <div>
                  <p className="mb-2 text-center text-xs font-bold uppercase tracking-[.18em] text-[#4CAF50]">Bước 1 / 2</p>
                  <h2 className="mb-3 text-center text-2xl font-bold text-gray-900 sm:text-3xl">
                    Chọn ngày khởi hành
                  </h2>

                  <div className="mb-6 text-center sm:px-6">
                    <p className="text-sm leading-relaxed text-gray-600 sm:text-base">
                      Tour khởi hành cố định vào <span className={`font-bold ${mainColorClass}`}>
                        các ngày {durationDays === 1 ? 'hằng ngày' : `${durationDays}, ${durationDays * 2}, ${durationDays * 3}...`}
                      </span> hàng tháng
                    </p>
                    <p className="mt-1 text-xs text-gray-400 sm:text-sm">
                      (Chỉ hiển thị ngày hợp lệ – tour kết thúc trong tháng)
                    </p>
                  </div>

                  <div className="booking-calendar rounded-2xl border border-gray-100 bg-white p-3 shadow-sm sm:p-5">
                    <DayPicker
                      mode="single"
                      selected={selectedDate}
                      onSelect={setSelectedDate}
                      locale={vi}
                      disabled={(date) => !isDateSelectable(date)}
                      modifiers={{ fixed: validDepartureDates }}
                      modifiersClassNames={{
                        fixed: 'rdp-day_fixed',
                      }}
                      className="rdp mx-auto"
                      classNames={{
                        day_button: 'h-9 w-9 rounded-xl text-sm transition sm:h-10 sm:w-10',
                        day_today: 'font-bold',
                        day_outside: 'pointer-events-none opacity-0',
                        day_disabled: 'cursor-not-allowed opacity-60',
                        button_previous: 'rounded-lg hover:bg-green-50',
                        button_next: 'rounded-lg hover:bg-green-50',
                      }}
                    />
                  </div>

                  <div className={`mt-5 flex items-center gap-3 rounded-2xl border p-4 ${selectedDate ? 'border-green-200 bg-green-50' : 'border-dashed border-gray-200 bg-gray-50'}`}>
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${selectedDate ? 'bg-white text-[#4CAF50]' : 'bg-white text-gray-400'}`}>
                      <FontAwesomeIcon icon={faCalendarDays} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{selectedDate ? 'Ngày khởi hành đã chọn' : 'Ngày khởi hành'}</p>
                      <p className={`mt-1 truncate font-semibold ${selectedDate ? 'text-gray-900' : 'text-gray-400'}`}>
                        {selectedDate ? format(selectedDate, 'EEEE, dd/MM/yyyy', { locale: vi }) : 'Chọn một ngày trên lịch'}
                      </p>
                      {selectedDate && <p className="mt-0.5 text-xs text-gray-500">Kết thúc ngày {format(addDays(selectedDate, durationDays - 1), 'dd/MM/yyyy', { locale: vi })}</p>}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={!selectedDate}
                    className="mt-6 flex w-full items-center justify-center rounded-xl bg-[#4CAF50] px-5 py-4 text-base font-bold text-white shadow-md transition hover:bg-[#388e3c] focus:outline-none focus:ring-4 focus:ring-green-200 disabled:cursor-not-allowed disabled:opacity-50 sm:text-lg"
                  >
                    Tiếp tục chọn số lượng
                    <FontAwesomeIcon icon={faArrowRight} className="ml-4" />
                  </button>
                </div>
              )}

              {/* BƯỚC 2 – ĐÃ CẬP NHẬT MÀU */}
              {step === 2 && (
                <div className="animate-fadeIn">
                  <p className="mb-2 text-center text-xs font-bold uppercase tracking-[.18em] text-[#4CAF50]">Bước 2 / 2</p>
                  <h2 className="mb-2 text-center text-2xl font-bold text-gray-900 sm:text-3xl">
                    Chọn số lượng khách
                  </h2>
                  <p className="mb-7 text-center text-sm text-gray-500">Chọn số người tham gia chuyến đi của bạn.</p>

                  <div className="space-y-4">
                    <div className="rounded-2xl border border-green-200 bg-green-50/70 p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-base font-bold text-gray-900 sm:text-lg">Người lớn</p>
                          <p className="mt-1 text-sm text-gray-500">
                            Từ 12 tuổi · {adultDiscount > 0 && <span className="mr-1 text-gray-400 line-through">{adultBasePrice.toLocaleString('vi-VN')} ₫</span>}
                            <span className="font-semibold text-orange-600">{adultPrice.toLocaleString('vi-VN')} ₫</span> / người
                          </p>
                          {adultDiscount > 0 && <span className="mt-1 inline-block rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-600">Tiết kiệm {adultDiscount}%</span>}
                        </div>
                        <QuantitySelector value={adults} onChange={setAdults} min={1} />
                      </div>
                    </div>

                    <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-base font-bold text-gray-900 sm:text-lg">Trẻ em</p>
                          <p className="mt-1 text-sm text-gray-500">
                            2–11 tuổi · {childDiscount > 0 && <span className="mr-1 text-gray-400 line-through">{childBasePrice.toLocaleString('vi-VN')} ₫</span>}
                            <span className="font-semibold text-orange-600">{childPrice.toLocaleString('vi-VN')} ₫</span> / trẻ
                          </p>
                          {childDiscount > 0 && <span className="mt-1 inline-block rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-600">Tiết kiệm {childDiscount}%</span>}
                        </div>
                        <QuantitySelector value={children} onChange={setChildren} min={0} />
                      </div>
                    </div>
                  </div>

                  <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
                    <button
                      type="button"
                      onClick={handleBack}
                      className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-5 py-3 font-semibold text-gray-600 transition hover:border-green-300 hover:text-[#388e3c] sm:justify-start"
                    >
                      <FontAwesomeIcon icon={faChevronLeft} />
                      Quay lại
                    </button>

                    <button 
                        type="button"
                        onClick={handleProceedToBooking}
                        className="flex-1 rounded-xl bg-[#4CAF50] px-5 py-4 text-base font-bold text-white shadow-md transition hover:bg-[#388e3c] focus:outline-none focus:ring-4 focus:ring-green-200 sm:text-lg"
                    >
                      Tiến hành thanh toán
                      <FontAwesomeIcon icon={faArrowRight} className="ml-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* PHẢI: Summary – ĐÃ CẬP NHẬT MÀU */}
            <div className="w-full border-t border-green-100 bg-gradient-to-br from-green-50 via-white to-emerald-50 p-5 sm:p-8 lg:w-2/5 lg:border-l lg:border-t-0 lg:p-10">
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[.18em] text-[#4CAF50]">Tóm tắt đặt tour</p>
                  <h3 className="mt-2 pr-8 text-xl font-bold leading-snug text-gray-900 sm:text-2xl">{tour.name}</h3>
                </div>

                <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
                  {selectedDate && (
                    <>
                      <p className="flex justify-between gap-3 text-sm text-gray-600">
                        <strong className="font-medium">Ngày đi</strong>{' '}
                        <span className="text-right font-semibold text-[#388e3c]">
                          {format(selectedDate, 'dd/MM/yyyy (EEEE)', { locale: vi })}
                        </span>
                      </p>
                      <p className="flex justify-between gap-3 text-sm text-gray-600">
                        <strong className="font-medium">Ngày về</strong>{' '}
                        <span className="text-right font-semibold text-gray-900">
                          {format(addDays(selectedDate, durationDays - 1), 'dd/MM/yyyy (EEEE)', { locale: vi })}
                        </span>
                      </p>
                    </>
                  )}
                  <p className="flex justify-between gap-3 text-sm text-gray-600">
                    <strong className="font-medium">Thời gian</strong>
                    <span className="font-semibold text-gray-900">{durationDays} ngày {durationDays - 1} đêm</span>
                  </p>
                  <p className="flex justify-between gap-3 text-sm text-gray-600">
                    <strong className="font-medium">Số khách</strong>
                    <span className="font-semibold text-gray-900">{adults} người lớn{children > 0 ? `, ${children} trẻ em` : ''}</span>
                  </p>
                </div>

                <div className="space-y-3 border-t border-dashed border-gray-300 pt-4 text-sm">
                  {adults > 0 && (
                    <div className="flex justify-between gap-3 text-gray-600">
                      <span>{adults} × Người lớn</span>
                      <span className="text-right font-medium text-gray-900">
                        {adultDiscount > 0 && <span className="mr-2 text-xs text-gray-400 line-through">{(adults * adultBasePrice).toLocaleString('vi-VN')} ₫</span>}
                        {(adults * adultPrice).toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  )}
                  {children > 0 && (
                    <div className="flex justify-between gap-3 text-gray-600">
                      <span>{children} × Trẻ em</span>
                      <span className="text-right font-medium text-gray-900">
                        {childDiscount > 0 && <span className="mr-2 text-xs text-gray-400 line-through">{(children * childBasePrice).toLocaleString('vi-VN')} ₫</span>}
                        {(children * childPrice).toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-[#4CAF50] p-4 text-white shadow-md sm:p-5">
                  {totalSavings > 0 && <p className="mb-2 text-right text-sm text-white/90">Bạn tiết kiệm {totalSavings.toLocaleString('vi-VN')} ₫</p>}
                  <div className="flex items-end justify-between gap-3">
                    <span>Tổng tiền</span>
                    <span className="text-xl font-extrabold sm:text-2xl">{total.toLocaleString('vi-VN')} ₫</span>
                  </div>
                  <p className="mt-1 text-right text-xs text-white/80">Giá đã tính theo số lượng khách</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

// QuantitySelector – ĐÃ CẬP NHẬT MÀU
const QuantitySelector: React.FC<{
  value: number;
  onChange: (v: number) => void;
  min?: number;
}> = ({ value, onChange, min = 0 }) => (
  <div className="flex shrink-0 items-center rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
    <button
      type="button"
      aria-label="Giảm số lượng"
      onClick={() => onChange(Math.max(min, value - 1))}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 transition hover:bg-green-50 hover:text-[#388e3c] disabled:cursor-not-allowed disabled:opacity-40 sm:h-10 sm:w-10"
      disabled={value <= min}
    >
      <FontAwesomeIcon icon={faMinus} className="text-[#4CAF50]" />
    </button>
    <span aria-live="polite" className="w-9 text-center text-base font-bold text-gray-900 sm:w-10 sm:text-lg">{value}</span>
    <button
      type="button"
      aria-label="Tăng số lượng"
      onClick={() => onChange(value + 1)}
      className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#4CAF50] text-white transition hover:bg-[#388e3c] sm:h-10 sm:w-10"
    >
      <FontAwesomeIcon icon={faPlus} />
    </button>
  </div>
);

export default PopupBooking;
