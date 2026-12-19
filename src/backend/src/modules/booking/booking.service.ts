// src/booking/booking.service.ts

import { Injectable, NotFoundException, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Booking } from '../../models/BookingModel/booking.model';
import { Tour } from '../../models/TourModel/tour.model';
import { AiTourQuote } from '../../models/AiTourModel/ai-tour-quote.model';
import { PriceOption } from '../../models/TourModel/price.model.';
import { TourDiscount } from '../../models/TourModel/tour_discount.model';
import { PayOSPayment } from '../../models/PaymentModel/payos-payment.model';
import { PayOSPaymentsService } from '../payos-payments/payos-payments.service';
import { Op } from 'sequelize';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingStatus, PaymentMethod } from '../../models/BookingModel/booking.model';
const aiQuoteSummary = { model: AiTourQuote, as: 'ai_tour_quote', attributes: ['id', 'tourId', 'tourTitle', 'expiresAt'], required: false };
@Injectable()
export class BookingService {
  constructor(
    @InjectModel(Booking)
    private bookingModel: typeof Booking,
    @InjectModel(Tour)
    private tourModel: typeof Tour,
    @InjectModel(PriceOption)
    private priceOptionModel: typeof PriceOption,
    @InjectModel(TourDiscount)
    private tourDiscountModel: typeof TourDiscount,
    @InjectModel(PayOSPayment)
    private payosPaymentModel: typeof PayOSPayment,
    private readonly payosPayments: PayOSPaymentsService,
  ) {}

  async create(createBookingDto: CreateBookingDto, user_id: number) { 
    if (!user_id) { // Kiểm tra bổ sung (mặc dù Guard sẽ làm việc này)
      throw new UnauthorizedException('Người dùng phải đăng nhập để đặt tour.');
    }
    
    // Read the tour row without joins. Keeping the availability check isolated
    // avoids joined association fields affecting the tour's status value.
    const tourRecord = await this.tourModel.findByPk(createBookingDto.tour_id, {
      attributes: ['tour_id', 'status', 'duration_days'],
      raw: true,
    });
    const tour = tourRecord as unknown as Pick<Tour, 'tour_id' | 'status' | 'duration_days'> | null;
    if (!tour) throw new NotFoundException('Tour không tồn tại!');
    const tourStatus = String(tour.status ?? '').trim().toLowerCase();
    if (tourStatus !== 'active') {
      throw new BadRequestException(
        `Tour hiện không mở đặt chỗ (trạng thái: ${tourStatus || 'chưa được cấu hình'}).`,
      );
    }

    const durationDays = Number(tour.duration_days);
    this.validateDepartureDate(createBookingDto.departure_date, durationDays);

    // Tính lại giá ở backend, không tin total_price do trình duyệt gửi lên.
    const priceOptions = await this.priceOptionModel.findAll({
      attributes: ['price_option_id', 'tour_id', 'option_name', 'price'],
      where: { tour_id: tour.tour_id },
      raw: true,
    }) as unknown as Array<{ option_name: string; price: number | string }>;
    const adultOption = priceOptions.find((option) =>
      /người lớn|adult/i.test(String(option.option_name ?? '')),
    );
    const childOption = priceOptions.find((option) =>
      /trẻ em|child/i.test(String(option.option_name ?? '')),
    );

    if (!adultOption) {
      throw new BadRequestException('Tour chưa được thiết lập giá người lớn.');
    }
    const adultBasePrice = Number(adultOption.price);
    if (!Number.isFinite(adultBasePrice) || adultBasePrice <= 0) {
      throw new BadRequestException('Giá người lớn của tour chưa hợp lệ.');
    }

    const discount = await this.tourDiscountModel.findOne({
      attributes: ['tour_id', 'discount_percent', 'is_active'],
      where: { tour_id: tour.tour_id },
      raw: true,
    }) as unknown as { discount_percent: number | string; is_active: boolean } | null;
    const discountPercent = discount && (discount.is_active === true || String(discount.is_active).toLowerCase() === 'true')
      ? Number(discount.discount_percent)
      : 0;
    if (!Number.isFinite(discountPercent)) {
      throw new BadRequestException('Mức giảm giá của tour chưa hợp lệ.');
    }
    const adultPrice = this.getDiscountedPrice(adultBasePrice, discountPercent);
    const childPrice = childOption
      ? this.getDiscountedPrice(Number(childOption.price), discountPercent)
      : Math.round(adultPrice * 0.7);
    const totalPrice =
      Number(createBookingDto.adults) * adultPrice +
      Number(createBookingDto.children || 0) * childPrice;

    if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
      throw new BadRequestException('Không thể xác định giá của đơn đặt tour.');
    }

    const existingBooking = await this.bookingModel.findOne({
      where: {
        user_id,
        tour_id: tour.tour_id,
        departure_date: createBookingDto.departure_date,
      },
    });
    if (existingBooking?.status === BookingStatus.Confirmed) {
      throw new BadRequestException('Bạn đã có đơn đặt tour này cho ngày khởi hành đã chọn.');
    }
    if (existingBooking?.status === BookingStatus.Pending) {
      if (
        Number(existingBooking.adults) !== Number(createBookingDto.adults) ||
        Number(existingBooking.children) !== Number(createBookingDto.children || 0) ||
        Math.round(Number(existingBooking.total_price)) !== totalPrice
      ) {
        throw new BadRequestException(
          'Bạn đã có đơn chờ cho tour và ngày này với số khách khác. Hãy xử lý đơn cũ trước khi tạo đơn mới.',
        );
      }
      if (createBookingDto.payment_method === PaymentMethod.PayOS && existingBooking.payment_method !== PaymentMethod.PayOS) {
        await existingBooking.update({ payment_method: PaymentMethod.PayOS });
      }
      return {
        success: true,
        message: 'Đã tìm thấy đơn đặt tour đang chờ của bạn.',
        data: existingBooking,
      };
    }
  
    // Đơn chỉ được xác nhận sau khi nhân viên xử lý/thanh toán.
    const initialStatus = BookingStatus.Pending;

    // Gán dữ liệu. user_id đã là number nên không cần gán null/any.
    const bookingData = {
        ...createBookingDto,
        user_id: user_id, // <<< Gán thẳng user_id (là number)
        total_price: totalPrice,
        status: initialStatus,
    };

    const booking = await this.bookingModel.create(bookingData as any); 
  
    return {
      success: true,
      message: 'Đặt tour thành công!',
      data: booking,
    };
  }

  private getDiscountedPrice(price: number, discountPercentValue: number): number {
    const basePrice = Number(price);
    const discountPercent = Math.min(100, Math.max(0, Number(discountPercentValue ?? 0)));
    return Math.round(basePrice * (1 - discountPercent / 100));
  }

  private validateDepartureDate(departureDate: string, durationDays: number) {
    if (!Number.isInteger(durationDays) || durationDays < 1) {
      throw new BadRequestException('Thời lượng tour không hợp lệ.');
    }

    const dateOnly = departureDate.slice(0, 10);
    const [year, month, day] = dateOnly.split('-').map(Number);
    const parsedDate = new Date(Date.UTC(year, month - 1, day));
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(dateOnly) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== dateOnly
    ) {
      throw new BadRequestException('Ngày khởi hành không hợp lệ.');
    }

    const todayParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const part = (type: string) => todayParts.find((item) => item.type === type)?.value ?? '';
    const todayInVietnam = `${part('year')}-${part('month')}-${part('day')}`;
    if (dateOnly < todayInVietnam) {
      throw new BadRequestException('Ngày khởi hành phải từ hôm nay trở đi.');
    }

    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if ((day - 1) % durationDays !== 0 || day + durationDays - 1 > daysInMonth) {
      throw new BadRequestException('Ngày khởi hành không nằm trong lịch khởi hành của tour.');
    }
  }

  async findActiveByUser(user_id: number) {
    const bookings = await this.bookingModel.findAll({
      where: { user_id, status: 'pending' },
      include: [
        {
          model: Tour, // <<< PHẢI ĐẢM BẢO 'Tour' ĐÃ ĐƯỢC IMPORT ĐÚNG
          attributes: ['tour_id', 'name', 'main_image_url', 'duration_days'],
        },
        aiQuoteSummary,
      ],
      order: [['booking_date', 'DESC']],
    });
    
    return bookings; // Trả về bookings (nên là Array<Booking>)
  }

  async findAllByUser(user_id: number) {
    const bookings = await this.bookingModel.findAll({
      where: { user_id },
      include: [Tour, aiQuoteSummary],
      order: [['booking_date', 'DESC']],
    });
    const payosBookingIds = bookings
      .filter((booking) => ['payos', 'vnpay', 'momo'].includes(String(booking.payment_method)))
      .map((booking) => booking.booking_id);
    if (!payosBookingIds.length) return bookings;

    const payments = await this.payosPaymentModel.findAll({
      where: { booking_id: { [Op.in]: payosBookingIds } },
      order: [['created_at', 'DESC']],
    });
    const latestPaymentByBooking = new Map<number, PayOSPayment>();
    for (const payment of payments) {
      if (!latestPaymentByBooking.has(payment.booking_id)) latestPaymentByBooking.set(payment.booking_id, payment);
    }
    return bookings.map((booking) => {
      const latest = latestPaymentByBooking.get(booking.booking_id);
      return {
        ...booking.toJSON(),
        payment_status: latest?.status || 'not_started',
      };
    });
  }

  createPayOSPayment(bookingId: number, userId: number) {
    return this.payosPayments.createPaymentForBooking(bookingId, userId);
  }

  async findOne(id: number, userId: number) {
    const booking = await this.bookingModel.findOne({
      where: { booking_id: id, user_id: userId },
      include: [Tour, aiQuoteSummary],
    });
    if (!booking) throw new NotFoundException('Không tìm thấy đơn đặt tour');
    return booking;
  }

  async cancel(id: number, user_id: number) {
    const booking = await this.bookingModel.findOne({
      where: { booking_id: id, user_id },
    });

    if (!booking) throw new NotFoundException('Không tìm thấy đơn hoặc bạn không có quyền');
    if (booking.status !== 'pending') {
      throw new BadRequestException('Chỉ có thể hủy đơn đang chờ xác nhận!');
    }

    if (booking.booking_type === 'AI_TOUR') {
      return this.bookingModel.sequelize!.transaction(async transaction => {
        const current = await this.bookingModel.findOne({ where: { booking_id: id, user_id },
          transaction, lock: transaction.LOCK.UPDATE });
        if (!current || current.status !== BookingStatus.Pending) throw new BadRequestException('Đơn không còn chờ xác nhận.');
        const payment = await this.payosPaymentModel.findOne({
          where: { booking_id: id, status: { [Op.in]: ['initiated', 'pending', 'succeeded', 'review_required'] } },
          transaction,
        });
        if (payment) throw new BadRequestException('Đơn đang có giao dịch PayOS. Cần xác nhận trạng thái giao dịch trước khi hủy.');
        await current.update({ status: BookingStatus.Cancelled }, { transaction });
        return { success: true, message: 'Hủy đơn thành công!' };
      });
    }
    await booking.destroy();
    return { success: true, message: 'Hủy đơn thành công!' };
  }
}
