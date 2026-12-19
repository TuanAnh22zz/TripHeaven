import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import type { Transaction } from 'sequelize';
import { AiTourQuote } from '../../models/AiTourModel/ai-tour-quote.model';
import type { QuoteLine } from '../../models/AiTourModel/ai-tour-quote.model';
import { CustomTour } from '../../models/AiTourModel/ai-tour.model';
import {
  Booking,
  BookingStatus,
  PaymentMethod,
} from '../../models/BookingModel/booking.model';
import {
  intValue,
  localToday,
  object,
  services,
  textValue,
} from './ai-tour.contract';

@Injectable()
export class AiTourQuotesService {
  constructor(
    @InjectModel(AiTourQuote) private readonly quotes: typeof AiTourQuote,
    @InjectModel(CustomTour) private readonly tours: typeof CustomTour,
    @InjectModel(Booking) private readonly bookings: typeof Booking,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.quotes.sequelize!;
  }

  private async getTour(
    id: string,
    userId?: number,
    transaction?: Transaction,
  ) {
    const tour = await this.tours.findOne({
      where: { id, ...(userId === undefined ? {} : { userId }) },
      transaction,
      lock: transaction?.LOCK.UPDATE,
    });
    if (!tour) throw new NotFoundException('Không tìm thấy lịch trình.');
    return tour;
  }

  private async latest(tourId: string, transaction?: Transaction) {
    return this.quotes.findOne({
      where: { tourId },
      order: [['version', 'DESC']],
      transaction,
    });
  }

  private status(quote: AiTourQuote, tour: CustomTour) {
    if (quote.tourVersion !== tour.version) return 'SUPERSEDED';
    if (
      quote.status === 'CONFIRMED' &&
      (!quote.expiresAt || quote.expiresAt.getTime() <= Date.now())
    )
      return 'EXPIRED';
    return quote.status;
  }

  private async view(
    quote: AiTourQuote,
    tour: CustomTour,
    transaction?: Transaction,
  ) {
    const booking = await this.bookings.findOne({
      where: { ai_tour_quote_id: quote.id, user_id: tour.userId },
      transaction,
    });
    return {
      id: quote.id,
      tourId: quote.tourId,
      version: quote.version,
      tourVersion: quote.tourVersion,
      status: this.status(quote, tour),
      currency: quote.currency,
      expiresAt: quote.expiresAt,
      total: quote.total === null ? null : Number(quote.total),
      lines: quote.lines.map(({ category, serviceRef, label, amount }) => ({
        category,
        serviceRef,
        label,
        amount,
      })),
      bookingId: booking?.booking_id || null,
      bookingStatus: booking?.status || null,
      reviewNote: quote.reviewNote,
    };
  }

  async get(userId: number, id: string) {
    const tour = await this.getTour(id, userId);
    const quote = await this.latest(id);
    return { quote: quote ? await this.view(quote, tour) : null };
  }

  async request(userId: number, id: string, input: unknown) {
    const data = object(input);
    const version = intValue(data.version, 'Phiên bản tour', 1, 2147483647);
    return this.db.transaction(async (transaction) => {
      const tour = await this.getTour(id, userId, transaction);
      if (tour.plan.demo || tour.request.startDate < localToday())
        throw new BadRequestException(
          'Lịch trình này không đủ điều kiện yêu cầu báo giá.',
        );
      if (tour.version !== version)
        throw new ConflictException(
          'Lịch trình đã thay đổi. Vui lòng tải lại.',
        );
      const previous = await this.latest(id, transaction);
      if (previous) {
        const current = await this.view(previous, tour, transaction);
        if (
          current.bookingId &&
          current.bookingStatus !== BookingStatus.Cancelled
        )
          return { quote: current };
        if (
          !current.bookingId &&
          ['PENDING_REVIEW', 'CONFIRMED'].includes(current.status)
        )
          return { quote: current };
      }
      const quote = await this.quotes.create(
        {
          tourId: id,
          userId,
          tourVersion: version,
          version: (previous?.version || 0) + 1,
          tourTitle: tour.plan.title,
          status: 'PENDING_REVIEW',
          snapshots: tour.plan.selectedServices,
          audit: [
            {
              action: 'REQUESTED',
              actor: userId,
              at: new Date().toISOString(),
            },
          ],
        },
        { transaction },
      );
      return { quote: await this.view(quote, tour, transaction) };
    });
  }

  async adminList(before?: unknown) {
    const rows = await this.quotes.findAll({
      where:
        before === 'CONFIRMED' || before === 'REJECTED'
          ? { status: before }
          : { status: 'PENDING_REVIEW' },
      order: [['createdAt', 'DESC']],
      limit: 50,
      attributes: [
        'id',
        'tourTitle',
        'tourVersion',
        'version',
        'status',
        'createdAt',
        'total',
        'expiresAt',
      ],
    });
    return rows;
  }

  private async findQuote(id: string) {
    const quote = await this.quotes.findByPk(id);
    if (!quote) throw new NotFoundException('Không tìm thấy báo giá.');
    return quote;
  }

  async adminGet(id: string) {
    const quote = await this.findQuote(id);
    const tour = await this.getTour(quote.tourId);
    return {
      quote,
      status: this.status(quote, tour),
      request: tour.request,
      plan: tour.plan,
      booking: (await this.view(quote, tour)).bookingId,
    };
  }

  async review(reviewerId: number, id: string, input: unknown) {
    const data = object(input);
    const previous = await this.findQuote(id);
    return this.db.transaction(async (transaction) => {
      const tour = await this.getTour(previous.tourId, undefined, transaction);
      const quote = (await this.quotes.findByPk(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      }))!;
      if (
        !quote ||
        this.status(quote, tour) !== 'PENDING_REVIEW' ||
        data.version !== quote.version
      ) {
        throw new ConflictException(
          'Báo giá đã được xử lý hoặc lịch trình đã thay đổi.',
        );
      }
      const reviewNote = textValue(data.note, 'Ghi chú xác minh', 500, true);
      if (data.action === 'reject') {
        await quote.update(
          {
            reviewerId,
            reviewNote,
            status: 'REJECTED',
            audit: [
              ...quote.audit,
              {
                action: 'REJECTED',
                actor: reviewerId,
                at: new Date().toISOString(),
              },
            ],
          },
          { transaction },
        );
      } else {
        if (
          data.action !== 'confirm' ||
          data.verified !== true ||
          tour.plan.demo ||
          tour.request.startDate < localToday()
        ) {
          throw new BadRequestException(
            'Cần xác minh các khoản giá với nhà cung cấp trước khi duyệt.',
          );
        }
        if (
          tour.plan.routeChecks?.some(
            (route) => route.travelMinutes > route.gapMinutes,
          )
        )
          throw new BadRequestException(
            'Hãy điều chỉnh lịch trình để đủ thời gian di chuyển trước khi duyệt.',
          );
        const now = Date.now();
        const expiresAt = new Date(
          typeof data.expiresAt === 'string' ? data.expiresAt : '',
        );
        if (
          !Number.isFinite(expiresAt.getTime()) ||
          expiresAt.getTime() <= now + 60_000 ||
          expiresAt.getTime() > now + 7 * 86400000 ||
          expiresAt.getTime() >
            Date.parse(tour.request.startDate + 'T23:59:59+07:00')
        ) {
          throw new BadRequestException(
            'Hạn báo giá phải còn ít nhất một phút, tối đa bảy ngày và trong phạm vi ngày khởi hành.',
          );
        }
        const lines = this.verifiedLines(data.lines, tour);
        const total = lines.reduce((sum, line) => sum + line.amount, 0);
        if (!Number.isSafeInteger(total) || total <= 0 || total > 1_000_000_000)
          throw new BadRequestException('Tổng tiền báo giá không hợp lệ.');
        await quote.update(
          {
            status: 'CONFIRMED',
            expiresAt,
            total,
            lines,
            reviewerId,
            reviewNote,
            audit: [
              ...quote.audit,
              {
                action: 'CONFIRMED',
                actor: reviewerId,
                at: new Date(now).toISOString(),
              },
            ],
          },
          { transaction },
        );
      }
      return { quote: await this.view(quote, tour, transaction) };
    });
  }

  private verifiedLines(input: unknown, tour: CustomTour): QuoteLine[] {
    if (!Array.isArray(input) || !input.length || input.length > 25)
      throw new BadRequestException('Cần danh sách chi phí đã xác minh.');
    const used = new Set<string>();
    const chosen = new Map(
      tour.plan.selectedServices.map((item) => [item.ref, item]),
    );
    const categoryValues = [...services, 'tax', 'service_fee'] as const;
    const lines = input.map((item) => {
      const row = object(item);
      const category = categoryValues.find((value) => value === row.category);
      if (!category) throw new BadRequestException('Nhóm giá không hợp lệ.');
      const amount = intValue(row.amount, 'Số tiền', 0, 1_000_000_000);
      const label = textValue(row.label, 'Tên dịch vụ', 120, true);
      const evidence = textValue(
        row.evidence,
        'Căn cứ từ nhà cung cấp',
        400,
        true,
      );
      const serviceRef = textValue(row.serviceRef, 'Mã dịch vụ', 200);
      const candidate = serviceRef ? chosen.get(serviceRef) : undefined;
      const requiresRef = [...chosen.values()].some(
        (service) => service.task === category,
      );
      if (
        (serviceRef && (!candidate || candidate.task !== category)) ||
        (requiresRef && !candidate)
      ) {
        throw new BadRequestException(
          'Chi phí phải khớp dịch vụ trong lịch trình.',
        );
      }
      const key = serviceRef || category;
      if (used.has(key))
        throw new BadRequestException('Mỗi dịch vụ chỉ được cộng giá một lần.');
      used.add(key);
      if (
        category === 'service_fee' &&
        !(
          amount > 0 &&
          amount === Number(this.config.get('AI_TOUR_SERVICE_FEE_VND'))
        )
      )
        throw new BadRequestException(
          'Phí dịch vụ chưa được cấu hình hoặc không khớp.',
        );
      return {
        category,
        amount,
        label,
        evidence,
        ...(serviceRef ? { serviceRef } : {}),
      };
    });
    const required = new Set(
      [...tour.request.includedCosts, ...chosen.values()].map((item) =>
        typeof item === 'string' ? item : item.task,
      ),
    );
    if (
      Array.from(required).some(
        (category) => !lines.some((line) => line.category === category),
      )
    ) {
      throw new BadRequestException(
        'Còn thiếu chi phí cần xác minh. Nhập 0 chỉ khi nguồn xác nhận miễn phí.',
      );
    }
    if (Array.from(chosen.keys()).some((ref) => !used.has(ref)))
      throw new BadRequestException('Còn dịch vụ chưa xác minh.');
    return lines;
  }

  async book(userId: number, quoteId: string, input: unknown) {
    const data = object(input);
    if (data.accepted !== true)
      throw new BadRequestException('Bạn cần chấp nhận báo giá trước khi đặt.');
    const previous = await this.findQuote(quoteId);
    if (previous.userId !== userId)
      throw new NotFoundException('Không tìm thấy báo giá.');
    return this.db.transaction(async (transaction) => {
      const tour = await this.getTour(previous.tourId, userId, transaction);
      const quote = await this.quotes.findByPk(quoteId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (
        !quote ||
        data.version !== quote.version ||
        data.tourVersion !== quote.tourVersion ||
        this.status(quote, tour) !== 'CONFIRMED' ||
        tour.plan.demo ||
        tour.request.startDate < localToday()
      ) {
        throw new ConflictException(
          'Báo giá đã hết hiệu lực hoặc không khớp lịch trình.',
        );
      }
      const existing = await this.bookings.findOne({
        where: { ai_tour_quote_id: quoteId },
        transaction,
      });
      if (existing) {
        if (existing.status === BookingStatus.Cancelled)
          throw new ConflictException(
            'Đơn trước đã hủy. Hãy yêu cầu báo giá mới.',
          );
        return { bookingId: existing.booking_id };
      }
      const name = textValue(data.name, 'Tên người liên hệ', 140, true);
      const email = textValue(data.email, 'Email', 220, true);
      const phone = textValue(data.phone, 'Số điện thoại', 20, true);
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !/^\+?[\d .-]{8,19}$/.test(phone)
      )
        throw new BadRequestException('Email hoặc số điện thoại chưa hợp lệ.');
      const amount = Number(quote.total);
      if (!Number.isSafeInteger(amount) || amount <= 0 || !quote.lines.length)
        throw new BadRequestException('Báo giá chưa đủ chi phí.');
      const booking = await this.bookings.create(
        {
          user_id: userId,
          booking_type: 'AI_TOUR',
          tour_id: null,
          ai_tour_quote_id: quote.id,
          departure_date: tour.request.startDate,
          adults: tour.request.adults,
          children: tour.request.children,
          total_price: amount,
          customer_name: name,
          customer_email: email,
          customer_phone: phone,
          status: BookingStatus.Pending,
          payment_method: PaymentMethod.PayOS,
        } as Booking,
        { transaction },
      );
      await quote.update(
        {
          audit: [
            ...quote.audit,
            { action: 'ACCEPTED', actor: userId, at: new Date().toISOString() },
          ],
        },
        { transaction },
      );
      return { bookingId: booking.booking_id };
    });
  }
}
