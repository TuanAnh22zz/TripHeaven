  // src/pages/Booking.tsx

  import React, { useState, useEffect } from 'react';
  import { useLocation, useNavigate } from 'react-router-dom';
  import { format, addDays } from 'date-fns';
  import { vi } from 'date-fns/locale';
  import Banner from "../Components/All/Banner";
  //@ts-ignore
  import LayoutContainer from "../Components/All/LayoutContainer";
  import { bookingService } from '../services/booking.service'; // Import service
  import { useAuth } from '../context/AuthContext'; // Import useAuth
  import { getDiscountedPrice, normalizeDiscountPercent } from '../utils/price';

  interface Guest {
    fullName: string;
  }

  interface BookingData {
    tour: {
      tour_id: number;
      name: string;
      duration_days: number;
      price: number;
      discount_percent?: number | string;
      price_options?: { option_name: string; price: number | string }[];
    };
    selectedDate: string;
    adults: number;
    children: number;
    total: number;
  }

  // Định nghĩa Enum cho Payment Method (phải khớp với backend DTO)
  type PaymentMethod = 'later' | 'bank' | 'payos';

  // Màu chính (giả định 'main' trong Tailwind là #4CAF50)
  const COLOR_MAIN_BG = 'bg-[#4CAF50]'; 
  const COLOR_MAIN_HOVER = 'hover:bg-[#388e3c]'; 
  const COLOR_MAIN_TEXT = 'text-main'; // Giữ nguyên text-main

  function Booking() {
    const location = useLocation();
    const navigate = useNavigate();
    const { user } = useAuth();

    const data = location.state as BookingData | undefined;

    // Form state
    const [form, setForm] = useState({
      firstName: user?.first_name || '',
      lastName: user?.last_name || '',
      email: user?.email || '',
      phone: user?.phone || '',
      address: '',
      city: '',
      country: 'Việt Nam',
      note: '',
      paymentMethod: 'later' as PaymentMethod, // <<< THÊM STATE PAYMENT METHOD
    });

    const [otherGuests, setOtherGuests] = useState<Guest[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
      if (!data?.tour) {
        alert('Không có thông tin tour! Vui lòng chọn lại.');
        window.location.href = '/';
        return;
      }

      // Khởi tạo danh sách khách phụ
      const totalGuests = data.adults + data.children;
      const numOtherGuests = totalGuests > 1 ? totalGuests - 1 : 0;
      setOtherGuests(Array.from({ length: numOtherGuests }, () => ({ fullName: '' })));

      // Tự động điền thông tin user nếu có
      if (user) {
          setForm(prevForm => ({
              ...prevForm,
              firstName: user.first_name || '',
              lastName: user.last_name || '',
              email: user.email || '',
              phone: user.phone || '',
          }));
      }

    }, [data, user]);

    if (!data) return null;

    const { tour, selectedDate, adults, children } = data;
    const startDate = new Date(selectedDate);
    const endDate = addDays(startDate, tour.duration_days - 1);

    // Tính giá người lớn & trẻ em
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
    const total = adults * adultPrice + children * childPrice;
    const originalTotal = adults * adultBasePrice + children * childBasePrice;
    const totalSavings = originalTotal - total;

    const handleGuestChange = (index: number, value: string) => {
      const updated = [...otherGuests];
      updated[index].fullName = value;
      setOtherGuests(updated);
    };

    // HÀM CHÍNH: BẤM "BOOK NOW" → LƯU VÀO DATABASE
    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (isSubmitting) return;

      if (!form.firstName || !form.lastName || !form.email || !form.phone || !form.address || !form.city) {
        alert('Vui lòng điền đầy đủ thông tin liên hệ bắt buộc (*)');
        return;
      }

      const missingGuest = otherGuests.some(g => !g.fullName.trim());
      if (missingGuest && otherGuests.length > 0) {
        alert('Vui lòng điền đầy đủ Họ và Tên của tất cả thành viên khác!');
        return;
      }
      
      
      const guestNamesPayload = otherGuests.map(g => g.fullName.trim()).join('; ');
      setIsSubmitting(true);
      try {
        const payload = {
          tour_id: tour.tour_id,
          payment_method: form.paymentMethod, 
          departure_date: selectedDate.split('T')[0], 
          adults,
          children,
          customer_name: `${form.firstName} ${form.lastName}`,
          customer_email: form.email,
          customer_phone: form.phone,
          
        
          
          note: [
            form.note.trim(),
            `Địa chỉ liên hệ: ${form.address}, ${form.city}, ${form.country}`,
            guestNamesPayload ? `Khách đi cùng: ${guestNamesPayload}` : '',
          ].filter(Boolean).join('\n') || undefined,
        };

        const response = await bookingService.createBooking(payload);
        if (response && response.success === true) {
          if (form.paymentMethod === 'payos') {
            const bookingId = Number(response.data?.booking_id);
            if (!bookingId) throw new Error('Đã tạo đơn nhưng không nhận được mã đơn hàng. Vui lòng thử thanh toán trong mục đơn hàng.');
            try {
              const session = await bookingService.createPayOSPayment(bookingId);
              window.location.assign(session.checkoutUrl);
            } catch (paymentError: any) {
              alert(paymentError.message || 'Đơn đã được lưu. Bạn có thể thử thanh toán lại trong mục đơn hàng.');
              navigate('/my-bookings');
            }
          } else {
            navigate('/my-bookings');
          }
        } else {
          alert(response?.message || 'Đặt tour chưa thành công. Vui lòng thử lại.');
        }
      } catch (error: any) {
        alert(error.message || 'Đặt tour thất bại! Vui lòng thử lại.');
      } finally {
        setIsSubmitting(false);
      }
    };

    return (
      <div>
        <Banner text1="Booking Details" text2="Home" />

        <LayoutContainer>
          <div className="flex flex-wrap py-10">
            {/* PHẦN FORM */}
            <div className="w-full lg:w-3/5 pr-0 lg:pr-[30px] bg-white animate-slideInLeft">
              <div className="p-8 lg:p-[30px]">

                {/* Coupon */}
                <div className="flex-col flex gap-y-[20px] p-[30px] bg-gray-50 rounded-xl mb-10">
                  <p className="text-main font-[700] text-[20px]">Have a Coupon code?</p>
                  <p>Add your coupon code below to get your discount.</p>
                  <div className="flex flex-row">
                    <div className="w-full lg:w-1/2">
                      <input type="text" className="w-full border-black border-[1px] border-r-0 p-[12px] rounded-s-lg outline-none" placeholder="Coupon code" />
                    </div>
                    <div className="w-full lg:w-1/2">
                      <button className="w-full rounded-e-lg bg-main text-white uppercase font-[700] py-[15px]">
                        Apply
                      </button>
                    </div>
                  </div>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="py-[40px] px-[24px]">
                  <h2 className="mb-[20px] font-[700] text-[20px] text-main">Billing Details (Contact Person)</h2>

                  <div className="flex flex-col gap-y-[30px]">
                    <div>
                      <label>First Name <span className="text-red-600">*</span></label>
                      <input
                        type="text"
                        required
                        value={form.firstName}
                        onChange={e => setForm({ ...form, firstName: e.target.value })}
                        className="w-full border-[1px] border-black p-[12px] rounded-[6px] mt-[10px]"
                      />
                    </div>
                    <div>
                      <label>Last Name <span className="text-red-600">*</span></label>
                      <input
                        type="text"
                        required
                        value={form.lastName}
                        onChange={e => setForm({ ...form, lastName: e.target.value })}
                        className="w-full border-[1px] border-black p-[12px] rounded-[6px] mt-[10px]"
                      />
                    </div>
                    <div>
                      <label>Email <span className="text-red-600">*</span></label>
                      <input
                        type="email"
                        required
                        value={form.email}
                        onChange={e => setForm({ ...form, email: e.target.value })}
                        className="w-full border-[1px] border-black p-[12px] rounded-[6px] mt-[10px]"
                      />
                    </div>
                    <div>
                      <label>Phone <span className="text-red-600">*</span></label>
                      <input
                        type="tel"
                        required
                        value={form.phone}
                        onChange={e => setForm({ ...form, phone: e.target.value })}
                        className="w-full border-[1px] border-black p-[12px] rounded-[6px] mt-[10px]"
                      />
                    </div>
                    <div>
                      <label>Address <span className="text-red-600">*</span></label>
                      <input
                        type="text"
                        required
                        value={form.address}
                        onChange={e => setForm({ ...form, address: e.target.value })}
                        className="w-full border-[1px] border-black p-[12px] rounded-[6px] mt-[10px]"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div>
                        <label>City <span className="text-red-600">*</span></label>
                        <input
                          type="text"
                          required
                          value={form.city}
                          onChange={e => setForm({ ...form, city: e.target.value })}
                          className="w-full border-[1px] border-black p-[12px] rounded-[6px] mt-[10px]"
                        />
                      </div>
                      <div>
                        <label>Country</label>
                        <input
                          type="text"
                          value={form.country}
                          onChange={e => setForm({ ...form, country: e.target.value })}
                          className="w-full border-[1px] border-black p-[12px] rounded-[6px] mt-[10px]"
                          
                        />
                      </div>
                    </div>
                    <div>
                      <label>Note (optional)</label>
                      <textarea
                        rows={4}
                        value={form.note}
                        onChange={e => setForm({ ...form, note: e.target.value })}
                        className="w-full border-[1px] border-black p-[12px] rounded-[6px] mt-[10px]"
                      />
                    </div>
                  </div>

                  {/* DANH SÁCH KHÁCH PHỤ */}
                  {otherGuests.length > 0 && (
                    <div className="mt-12 pt-8 border-t-4 border-dashed border-gray-300">
                      <h2 className="text-2xl font-bold text-main mb-6">Thông tin các thành viên khác</h2>
                      <div className="space-y-6">
                        {otherGuests.map((guest, index) => (
                          <div key={index} className="bg-gray-50 p-6 rounded-xl border">
                            <label className="block font-medium text-lg mb-2">
                              Khách {index + 2} <span className="text-red-600">*</span>
                            </label>
                            <input
                              type="text"
                              required
                              value={guest.fullName}
                              onChange={(e) => handleGuestChange(index, e.target.value)}
                              placeholder="Họ và tên đầy đủ"
                              className="w-full border border-gray-400 p-4 rounded-lg focus:border-[#4CAF50] outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* PHƯƠNG THỨC THANH TOÁN */}
                  <div className="mt-16">
                    <h2 className="text-2xl font-bold text-main mb-8">Payment Method</h2>
                    <div className="space-y-6">
                      <label className="flex items-center gap-4 text-lg">
                        <input type="radio" name="payment" value="later" checked={form.paymentMethod === 'later'} onChange={() => setForm({ ...form, paymentMethod: 'later' })} className="w-6 h-6" />
                        <span>Book Now Pay Later</span>
                      </label>
                      <label className="flex items-center gap-4 text-lg">
                        <input type="radio" name="payment" value="bank" checked={form.paymentMethod === 'bank'} onChange={() => setForm({ ...form, paymentMethod: 'bank' })} className="w-6 h-6" />
                        <span>Bank Transfer</span>
                      </label>
                      <label className="flex items-start gap-4 text-lg">
                        <input type="radio" name="payment" value="payos" checked={form.paymentMethod === 'payos'} onChange={() => setForm({ ...form, paymentMethod: 'payos' })} className="w-6 h-6 mt-1 accent-[#4CAF50]" />
                        <span><strong>PayOS</strong><span className="block text-sm text-gray-500">Quét mã VietQR hoặc chuyển khoản ngân hàng</span></span>
                      </label>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full mt-16 py-6 text-2xl font-bold bg-[#4CAF50] hover:bg-[#388e3c] text-white rounded-xl shadow-2xl transition uppercase disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSubmitting ? 'ĐANG XỬ LÝ...' : 'BOOK NOW'}
                  </button>

                </form>
              </div>
            </div>

            <div className="w-full lg:w-2/5 py-[32px] px-[24px] drop-shadow-lg bg-white h-fit animate-slideInRight mt-10 lg:mt-0">
              <div className="flex flex-col gap-y-[40px]">
                <h2 className="text-[28px] uppercase font-[700] text-main">Booking Summary</h2>

                <div className="bg-gray-50 py-8 px-6 rounded-xl">
                  <h3 className="text-2xl font-bold mb-4">{tour.name}</h3>
                  <p className="text-lg">Ngày đi: <strong>{format(startDate, 'dd/MM/yyyy (EEEE)', { locale: vi })}</strong></p>
                  <p className="text-lg">Ngày về: <strong>{format(endDate, 'dd/MM/yyyy (EEEE)', { locale: vi })}</strong></p>
                  <p className="text-lg mt-4">Mã tour: <strong>TOUR-{tour.tour_id.toString().padStart(4, '0')}</strong></p>
                </div>

                <div className="space-y-4 text-xl">
                  {adults > 0 && (
                    <div className="flex justify-between">
                      <span>{adults} Người lớn</span>
                      <span className="text-right">
                        {adultDiscount > 0 && <span className="mr-2 text-sm text-gray-400 line-through">{(adults * adultBasePrice).toLocaleString('vi-VN')}₫</span>}
                        <strong>{(adults * adultPrice).toLocaleString('vi-VN')}₫</strong>
                      </span>
                    </div>
                  )}
                  {children > 0 && (
                    <div className="flex justify-between">
                      <span>{children} Trẻ em</span>
                      <span className="text-right">
                        {childDiscount > 0 && <span className="mr-2 text-sm text-gray-400 line-through">{(children * childBasePrice).toLocaleString('vi-VN')}₫</span>}
                        <strong>{(children * childPrice).toLocaleString('vi-VN')}₫</strong>
                      </span>
                    </div>
                  )}
                  <hr className="border-2 border-main my-6" />
                  {totalSavings > 0 && (
                    <div className="flex justify-between text-base font-semibold text-orange-600">
                      <span>Chiết khấu đã áp dụng</span>
                      <span>−{totalSavings.toLocaleString('vi-VN')}₫</span>
                    </div>
                  )}
                  <div className="flex justify-between text-3xl font-bold text-main">
                    <span>Tổng cộng:</span>
                    <span>{total.toLocaleString('vi-VN')}₫</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </LayoutContainer>
      </div>
    );
  }

  export default Booking;
