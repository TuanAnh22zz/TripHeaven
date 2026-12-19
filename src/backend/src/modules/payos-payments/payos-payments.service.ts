import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import axios from 'axios';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { Transaction } from 'sequelize';
import { Op } from 'sequelize';
import { Booking, BookingStatus, PaymentMethod } from '../../models/BookingModel/booking.model';
import { PayOSPayment } from '../../models/PaymentModel/payos-payment.model';
import { PayOSPaymentEvent } from '../../models/PaymentModel/payos-payment-event.model';
import { User } from '../../models/UserModel/user.model';
import { Tour } from '../../models/TourModel/tour.model';
import { AiTourQuote } from '../../models/AiTourModel/ai-tour-quote.model';
import { CustomTour } from '../../models/AiTourModel/ai-tour.model';
import { localToday } from '../ai-tours/ai-tour.contract';
import { createHash } from 'crypto';

type PayOSWebhook = {
  code?: string;
  desc?: string;
  success?: boolean;
  signature?: string;
  data?: Record<string, unknown>;
};

@Injectable()
export class PayOSPaymentsService {
  private readonly logger = new Logger(PayOSPaymentsService.name);
  private readonly apiUrl = 'https://api-merchant.payos.vn/v2/payment-requests';

  constructor(
    private readonly config: ConfigService,
    @InjectModel(PayOSPayment) private readonly paymentModel: typeof PayOSPayment,
    @InjectModel(Booking) private readonly bookingModel: typeof Booking,
    @InjectModel(PayOSPaymentEvent) private readonly eventModel: typeof PayOSPaymentEvent,
  ) {}

  async createPaymentForBooking(bookingId: number, userId: number) {
    const bookingRecord = await this.bookingModel.findOne({
      attributes: ['booking_id', 'user_id', 'status', 'payment_method', 'total_price', 'booking_type', 'ai_tour_quote_id'],
      where: { booking_id: bookingId, user_id: userId },
      raw: true,
    });
    const booking = bookingRecord;
    if (!booking) throw new NotFoundException('Không tìm thấy đơn đặt tour.');
    const bookingStatus = String(booking.status ?? '').trim().toLowerCase();
    if (bookingStatus !== BookingStatus.Pending) {
      throw new BadRequestException(`Đơn đặt tour không còn chờ thanh toán (trạng thái: ${bookingStatus || 'không xác định'}).`);
    }
    // This endpoint is an explicit request to pay through PayOS. Allow a
    // pending booking originally created as "later" or "bank" to switch too.
    if (String(booking.payment_method ?? '').trim().toLowerCase() !== PaymentMethod.PayOS) {
      const [updatedCount] = await this.bookingModel.update(
        { payment_method: PaymentMethod.PayOS },
        { where: { booking_id: bookingId, user_id: userId, status: BookingStatus.Pending } },
      );
      if (!updatedCount) {
        throw new BadRequestException('Đơn đặt tour không còn chờ thanh toán. Hãy tải lại danh sách đơn hàng.');
      }
    }

    const amount = Math.round(Number(booking.total_price));
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new BadRequestException('Số tiền của đơn đặt tour không hợp lệ.');
    }
    const aiExpiration = booking.booking_type === 'AI_TOUR' ? await this.aiPaymentExpiration(booking) : undefined;

    const existing = await this.paymentModel.findOne({ where: { booking_id: bookingId }, order: [['created_at', 'DESC']] });
    if (existing?.status === 'review_required') {
      throw new BadRequestException('Giao dịch đang cần Admin kiểm tra. Vui lòng liên hệ hỗ trợ trước khi tạo thanh toán mới.');
    }
    if (existing?.status === 'pending' && existing.checkout_url) {
      return { orderCode: Number(existing.order_code), checkoutUrl: existing.checkout_url };
    }
    if (existing?.status === 'initiated') {
      if (aiExpiration || Date.now() - new Date(existing.created_at).getTime() < 120_000) {
        throw new ServiceUnavailableException('Yêu cầu thanh toán đang được xử lý. Vui lòng thử lại sau ít phút.');
      }
      await existing.update({ status: 'failed', result_message: 'Yêu cầu tạo link hết thời gian chờ.' });
    }

    const clientId = this.required('PAYOS_CLIENT_ID');
    const apiKey = this.required('PAYOS_API_KEY');
    const checksumKey = this.required('PAYOS_CHECKSUM_KEY');
    const returnUrl = this.config.get<string>('PAYOS_RETURN_URL') || 'http://localhost:5173/payment/payos/return';
    const cancelUrl = this.config.get<string>('PAYOS_CANCEL_URL') || 'http://localhost:5173/payment/payos/return?cancel=true';
    const orderCode = Date.now() * 100 + randomInt(0, 100);
    if (!Number.isSafeInteger(orderCode)) throw new ServiceUnavailableException('Không tạo được mã thanh toán PayOS.');

    const description = `Tour ${String(orderCode).slice(-4)}`;
    const signatureData = [
      `amount=${amount}`,
      `cancelUrl=${cancelUrl}`,
      `description=${description}`,
      `orderCode=${orderCode}`,
      `returnUrl=${returnUrl}`,
    ].join('&');
    const signature = this.sign(signatureData, checksumKey);
    const paymentData = {
      booking_id: bookingId,
      order_code: String(orderCode),
      amount: String(amount),
      currency: 'VND',
      description,
      status: 'initiated',
    };
    const payment = aiExpiration
      ? await this.bookingModel.sequelize!.transaction(async transaction => {
          const locked = await this.bookingModel.findOne({ where: { booking_id: bookingId, user_id: userId },
            transaction, lock: transaction.LOCK.UPDATE });
          if (!locked || locked.status !== BookingStatus.Pending) throw new BadRequestException('Đơn không còn chờ thanh toán.');
          await this.aiPaymentExpiration(locked, transaction);
          const active = await this.paymentModel.findOne({
            where: { booking_id: bookingId, status: { [Op.in]: ['initiated', 'pending', 'succeeded', 'review_required'] } },
            transaction,
          });
          if (active) throw new BadRequestException('Đơn đã có giao dịch đang xử lý. Hãy tải lại trước khi thanh toán.');
          return this.paymentModel.create(paymentData as PayOSPayment, { transaction });
        })
      : await this.paymentModel.create(paymentData as PayOSPayment);

    try {
      const response = await axios.post(this.apiUrl, {
        orderCode,
        amount,
        description,
        items: [{ name: `Tour ${bookingId}`.slice(0, 50), quantity: 1, price: amount }],
        cancelUrl,
        returnUrl,
        signature,
        ...(aiExpiration ? { expiredAt: aiExpiration } : {}),
      }, {
        timeout: 30_000,
        headers: { 'x-client-id': clientId, 'x-api-key': apiKey, 'Content-Type': 'application/json' },
      });

      const data = response.data?.data;
      if (response.data?.code !== '00' || data?.orderCode !== orderCode || Number(data?.amount) !== amount ||
        typeof data?.paymentLinkId !== 'string' || !this.isPayOSCheckoutUrl(data?.checkoutUrl)) {
        throw new Error('PayOS returned an invalid payment link response.');
      }
      await payment.reload();
      await payment.update({
        status: payment.status === 'succeeded' ? 'succeeded' : 'pending',
        payment_link_id: data.paymentLinkId,
        checkout_url: data.checkoutUrl,
        qr_code: typeof data.qrCode === 'string' ? data.qrCode : null,
        result_message: String(response.data?.desc || 'Payment link created').slice(0, 255),
      });
      await this.recordEvent({ payment_id: payment.payment_id, order_code: String(orderCode), event_type: 'payment_link', outcome: 'created', note: 'PayOS payment link created.' });
      return { orderCode, checkoutUrl: data.checkoutUrl, qrCode: typeof data.qrCode === 'string' ? data.qrCode : null, amount, currency: 'VND', description };
    } catch (error) {
      const uncertainResult = axios.isAxiosError(error) && !error.response;
      await payment.update({
        status: uncertainResult ? 'initiated' : 'failed',
        result_message: uncertainResult ? 'Đang chờ xác nhận kết quả tạo link.' : 'Không thể tạo link thanh toán PayOS.',
      });
      const safeReason = axios.isAxiosError(error) ? `HTTP ${error.response?.status || 'network error'}` : 'invalid provider response';
      await this.recordEvent({ payment_id: payment.payment_id, order_code: String(orderCode), event_type: 'payment_link', outcome: uncertainResult ? 'uncertain' : 'failed', note: safeReason });
      this.logger.error(`PayOS payment link creation failed for booking ${bookingId}: ${safeReason}`);
      throw new ServiceUnavailableException('Không thể tạo link thanh toán PayOS lúc này. Đơn đặt tour vẫn được lưu, bạn có thể thử lại trong mục đơn hàng.');
    }
  }

  private async aiPaymentExpiration(booking: Booking, transaction?: Transaction) {
    const quote = booking.ai_tour_quote_id ? await AiTourQuote.findByPk(booking.ai_tour_quote_id, { transaction }) : null;
    const tour = quote ? await CustomTour.findByPk(quote.tourId, { transaction }) : null;
    if (!quote || !tour || quote.status !== 'CONFIRMED' || tour.plan.demo ||
      tour.request.startDate < localToday() || quote.tourVersion !== tour.version ||
      booking.user_id !== quote.userId || tour.userId !== quote.userId ||
      Number(quote.total) !== Number(booking.total_price) ||
      !quote.lines.length || !quote.expiresAt || quote.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('Báo giá của đơn AI đã hết hiệu lực hoặc không còn khớp.');
    }
    return Math.floor(quote.expiresAt.getTime() / 1000);
  }

  async getPaymentStatus(orderCode: string, userId: number) {
    const payment = await this.paymentModel.findOne({
      where: { order_code: orderCode },
      include: [{ model: Booking, where: { user_id: userId }, attributes: ['booking_id', 'status', 'booking_type'] }],
    });
    if (!payment) throw new NotFoundException('Không tìm thấy giao dịch.');
    return {
      orderCode: payment.order_code, status: payment.status, message: payment.result_message,
      amount: Number(payment.amount), currency: payment.currency || 'VND', description: payment.description,
      checkoutUrl: payment.checkout_url, qrCode: payment.qr_code, paidAt: payment.paid_at,
      bookingId: payment.booking_id,
      bookingType: payment.booking?.booking_type,
    };
  }

  async handleWebhook(payload: PayOSWebhook) {
    const checksumKey = this.config.get<string>('PAYOS_CHECKSUM_KEY');
    if (!checksumKey || !payload.data || typeof payload.signature !== 'string') {
      throw new BadRequestException('Webhook PayOS không hợp lệ.');
    }
    const data = payload.data;
    const expectedSignature = this.sign(this.toWebhookSignatureData(data), checksumKey);
    if (!this.safeCompare(expectedSignature, payload.signature)) {
      throw new BadRequestException('Chữ ký webhook PayOS không hợp lệ.');
    }

    const orderCode = String(data.orderCode ?? '');
    const eventKey = createHash('sha256').update(payload.signature).digest('hex');
    const ref = String(data.reference ?? '') || null;
    const paid = payload.success === true && payload.code === '00' && data.code === '00';
    let outcome = 'ignored';
    await this.paymentModel.sequelize!.transaction(async (transaction: Transaction) => {
      const duplicate = await this.eventModel.findOne({ where: { event_key: eventKey }, transaction, lock: transaction.LOCK.UPDATE });
      if (duplicate) { outcome = 'duplicate'; return; }
      const payment = await this.paymentModel.findOne({ where: { order_code: orderCode }, transaction, lock: transaction.LOCK.UPDATE });
      if (!payment) {
        outcome = 'unknown_order';
        await this.eventModel.create({ event_key: eventKey, event_type: 'webhook', outcome, order_code: orderCode || null, transaction_reference: ref, note: 'Signed webhook references an unknown order.', safe_data: this.safeWebhookData(payload) } as any, { transaction });
        return;
      }
      const duplicateAfterPaymentLock = await this.eventModel.findOne({ where: { event_key: eventKey }, transaction, lock: transaction.LOCK.UPDATE });
      if (duplicateAfterPaymentLock) { outcome = 'duplicate'; return; }
      const booking = await this.bookingModel.findByPk(payment.booking_id, { transaction, lock: transaction.LOCK.UPDATE });
      let mismatch: string | null = null;
      if (Number(payment.amount) !== Number(data.amount)) mismatch = 'Webhook amount does not match payment amount.';
      else if (payment.payment_link_id && data.paymentLinkId && payment.payment_link_id !== data.paymentLinkId) mismatch = 'Webhook payment link does not match.';
      else if (!booking || Number(booking.total_price) !== Number(payment.amount)) mismatch = 'Booking amount does not match verified payment amount.';
      if (mismatch) {
        outcome = 'review_required';
        await payment.update({ status: 'review_required', failure_reason: mismatch, result_message: 'Giao dịch cần Admin kiểm tra; trạng thái đặt tour chưa được xác nhận.' }, { transaction });
      } else if (paid && payment.status !== 'succeeded' && booking) {
        if (booking.status !== BookingStatus.Pending && booking.status !== BookingStatus.Confirmed) {
          outcome = 'review_required';
          await payment.update({ status: 'review_required', failure_reason: `Booking cannot transition from ${booking.status}.` }, { transaction });
        } else {
          outcome = 'succeeded';
          await payment.update({ status: 'succeeded', transaction_reference: ref, result_message: 'Thanh toán thành công qua PayOS.', paid_at: new Date(), failure_reason: null }, { transaction });
          if (booking.status === BookingStatus.Pending) await booking.update({ status: BookingStatus.Confirmed }, { transaction });
        }
      } else if (payment.status === 'succeeded') outcome = 'already_succeeded';
      else if (!paid) {
        const canceled = data.canceled === true || data.status === 'CANCELLED';
        const expired = data.status === 'EXPIRED';
        outcome = canceled ? 'cancelled' : expired ? 'expired' : 'not_successful';
        if (['initiated', 'pending'].includes(payment.status)) await payment.update({ status: canceled ? 'cancelled' : expired ? 'expired' : 'failed', cancelled_at: canceled ? new Date() : null, expired_at: expired ? new Date() : null, failure_reason: String(data.desc ?? payload.desc ?? 'Payment not successful').slice(0, 255) }, { transaction });
      }
      await this.eventModel.create({ payment_id: payment.payment_id, event_key: eventKey, event_type: 'webhook', outcome, order_code: orderCode, transaction_reference: ref, note: mismatch || String(data.desc ?? payload.desc ?? outcome).slice(0, 500), safe_data: this.safeWebhookData(payload) } as any, { transaction });
    });
    if (outcome === 'review_required') this.logger.error(`PayOS webhook requires review for order ${orderCode}.`);
    return { success: true, message: outcome === 'duplicate' ? 'Webhook already processed.' : 'Webhook received.', outcome };
  }

  async listAdminPayments(query: Record<string, any>) {
    const page = Math.min(1_000_000, Math.max(1, Math.trunc(Number(query.page) || 1)));
    const limit = Math.min(100, Math.max(1, Math.trunc(Number(query.limit) || 20)));
    const where: any = {};
    if (query.status) where.status = query.status;
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
    const localDate = (value: unknown, endOfDay: boolean) => {
      if (typeof value !== 'string' || !dateOnly.test(value)) return undefined;
      const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}+07:00`);
      return Number.isNaN(date.valueOf()) ? undefined : date;
    };
    const from = localDate(query.from, false);
    const to = localDate(query.to, true);
    if (from || to) where.created_at = { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) };
    if (query.method) where['$booking.payment_method$'] = query.method;
    const term = typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
    if (term) {
      const numeric = /^\d+$/.test(term) && Number.isSafeInteger(Number(term));
      const pattern = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
      where[Op.or] = [
        { transaction_reference: { [Op.iLike]: pattern } },
        { payment_link_id: { [Op.iLike]: pattern } },
        { '$booking.customer_name$': { [Op.iLike]: pattern } },
        { '$booking.customer_email$': { [Op.iLike]: pattern } },
        { '$booking.tour.name$': { [Op.iLike]: pattern } },
        { '$booking.ai_tour_quote.tour_title$': { [Op.iLike]: pattern } },
        ...(numeric ? [{ order_code: Number(term) }] : []),
        ...(numeric && Number(term) <= 2_147_483_647 ? [{ booking_id: Number(term) }] : []),
      ];
    }
    const result = await this.paymentModel.findAndCountAll({
      where, limit, offset: (page - 1) * limit,
      order: [[query.sort === 'amount' ? 'amount' : 'created_at', query.direction === 'asc' ? 'ASC' : 'DESC'], ['payment_id', 'DESC']],
      distinct: true, subQuery: false,
      include: [{ model: Booking, as: 'booking', required: Boolean(query.method), include: [
        { model: User, as: 'user', attributes: ['user_id', 'first_name', 'last_name', 'email', 'phone'], required: false },
        { model: Tour, as: 'tour', attributes: ['tour_id', 'name'], required: false },
        { model: AiTourQuote, as: 'ai_tour_quote', attributes: ['id', 'tourTitle'], required: false },
      ] }],
    });
    return { items: result.rows, total: result.count, page, limit, totalPages: Math.ceil(result.count / limit) };
  }

  async getAdminPayment(id: number) {
    const payment = await this.paymentModel.findByPk(id, { include: [
      { model: Booking, as: 'booking', include: [
        { model: User, as: 'user', attributes: ['user_id', 'first_name', 'last_name', 'email', 'phone'] },
        { model: Tour, as: 'tour', attributes: ['tour_id', 'name'], required: false },
        { model: AiTourQuote, as: 'ai_tour_quote', attributes: ['id', 'tourTitle'], required: false },
      ] },
      { model: PayOSPaymentEvent, as: 'events', separate: true, order: [['created_at', 'DESC'], ['event_id', 'DESC']] },
    ] });
    if (!payment) throw new NotFoundException('Không tìm thấy giao dịch.');
    return payment;
  }

  async getAdminPaymentStatistics() {
    const [total, paid, pending, failed, cancelled, refunded] = await Promise.all([
      this.paymentModel.count(), this.paymentModel.count({ where: { status: 'succeeded' } }),
      this.paymentModel.count({ where: { status: { [Op.in]: ['initiated', 'pending'] } } }),
      this.paymentModel.count({ where: { status: { [Op.in]: ['failed', 'expired'] } } }),
      this.paymentModel.count({ where: { status: 'cancelled' } }),
      this.paymentModel.sum('refunded_amount', { where: { refunded_amount: { [Op.gt]: 0 } } }),
    ]);
    const revenue = await this.paymentModel.sum('amount', { where: { status: 'succeeded' } });
    const rows = await this.paymentModel.findAll({ attributes: ['amount', 'paid_at'], where: { status: 'succeeded', paid_at: { [Op.ne]: null } }, raw: true });
    const byDay: Record<string, number> = {};
    const byMonth: Record<string, number> = {};
    for (const row of rows as any[]) {
      const day = new Date(row.paid_at).toISOString().slice(0, 10);
      const month = day.slice(0, 7);
      byDay[day] = (byDay[day] || 0) + Number(row.amount);
      byMonth[month] = (byMonth[month] || 0) + Number(row.amount);
    }
    return { totalTransactions: total, succeededTransactions: paid, pendingTransactions: pending, failedTransactions: failed, cancelledTransactions: cancelled, paidRevenue: Number(revenue || 0), refundedAmount: Number(refunded || 0), revenueByDay: byDay, revenueByMonth: byMonth };
  }

  async reconcileAdminPayment(paymentId: number) {
    const payment = await this.paymentModel.findByPk(paymentId);
    if (!payment) throw new NotFoundException('Không tìm thấy giao dịch.');
    const clientId = this.required('PAYOS_CLIENT_ID');
    const apiKey = this.required('PAYOS_API_KEY');
    let response: any;
    try {
      response = (await axios.get(`${this.apiUrl}/${encodeURIComponent(payment.order_code)}`, {
        timeout: 15_000,
        headers: { 'x-client-id': clientId, 'x-api-key': apiKey },
      })).data;
    } catch (error) {
      const reason = axios.isAxiosError(error) ? `HTTP ${error.response?.status || 'network error'}` : 'provider error';
      this.logger.warn(`PayOS reconciliation failed for payment ${paymentId}: ${reason}`);
      throw new ServiceUnavailableException('Không thể đối soát với PayOS lúc này.');
    }
    const data = response?.data as Record<string, unknown> | undefined;
    const checksumKey = this.required('PAYOS_CHECKSUM_KEY');
    if (response?.code !== '00' || !data || typeof response.signature !== 'string' ||
      !this.safeCompare(this.sign(this.toWebhookSignatureData(data), checksumKey), response.signature)) {
      throw new ServiceUnavailableException('Phản hồi đối soát PayOS không hợp lệ.');
    }
    if (String(data.orderCode) !== String(payment.order_code)) {
      throw new ServiceUnavailableException('Mã đơn trong phản hồi đối soát PayOS không khớp.');
    }

    const eventKey = createHash('sha256').update(`reconcile:${payment.payment_id}:${response.signature}`).digest('hex');
    let outcome = 'pending';
    let existingEvent: PayOSPaymentEvent | null = null;
    await this.paymentModel.sequelize!.transaction(async (transaction: Transaction) => {
      const lockedPayment = await this.paymentModel.findByPk(paymentId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!lockedPayment) throw new NotFoundException('Không tìm thấy giao dịch.');
      const duplicate = await this.eventModel.findOne({ where: { event_key: eventKey }, transaction, lock: transaction.LOCK.UPDATE });
      if (duplicate?.outcome === 'succeeded') { outcome = 'succeeded'; return; }
      if (duplicate) existingEvent = duplicate;
      const booking = await this.bookingModel.findByPk(lockedPayment.booking_id, { transaction, lock: transaction.LOCK.UPDATE });
      const payosStatus = String(data.status ?? '').toUpperCase();
      const amountPaid = Number(data.amountPaid);
      let note = `PayOS status: ${payosStatus || 'unknown'}.`;
      if (payosStatus === 'PAID') {
        if (!booking || amountPaid !== Number(lockedPayment.amount) || Number(booking.total_price) !== amountPaid) {
          outcome = 'review_required';
          note = 'PayOS reports paid but the verified amount does not match this booking.';
          await lockedPayment.update({ status: 'review_required', failure_reason: note }, { transaction });
        } else if (booking.status !== BookingStatus.Pending && booking.status !== BookingStatus.Confirmed) {
          outcome = 'review_required';
          note = `PayOS reports paid but booking status is ${booking.status}.`;
          await lockedPayment.update({ status: 'review_required', failure_reason: note }, { transaction });
        } else {
          outcome = 'succeeded';
          const transactions = Array.isArray(data.transactions) ? data.transactions as Array<Record<string, unknown>> : [];
          const transactionRef = transactions.length ? String(transactions[transactions.length - 1].reference ?? '') || null : lockedPayment.transaction_reference;
          await lockedPayment.update({ status: 'succeeded', transaction_reference: transactionRef, paid_at: lockedPayment.paid_at || new Date(), failure_reason: null, result_message: 'PayOS xác nhận đã thanh toán khi đối soát.' }, { transaction });
          if (booking.status === BookingStatus.Pending) await booking.update({ status: BookingStatus.Confirmed }, { transaction });
        }
      } else if (payosStatus === 'CANCELLED' && ['initiated', 'pending'].includes(lockedPayment.status)) {
        outcome = 'cancelled';
        await lockedPayment.update({ status: 'cancelled', cancelled_at: new Date(), failure_reason: 'PayOS payment link was cancelled.' }, { transaction });
      } else if (payosStatus === 'EXPIRED' && ['initiated', 'pending'].includes(lockedPayment.status)) {
        outcome = 'expired';
        await lockedPayment.update({ status: 'expired', expired_at: new Date(), failure_reason: 'PayOS payment link expired.' }, { transaction });
      } else if (lockedPayment.status === 'succeeded') outcome = 'already_succeeded';
      const eventValues = { payment_id: lockedPayment.payment_id, event_key: eventKey, event_type: 'reconciliation', outcome, order_code: lockedPayment.order_code, transaction_reference: lockedPayment.transaction_reference, note, safe_data: { status: data.status, amountPaid: data.amountPaid, amountRemaining: data.amountRemaining, orderCode: data.orderCode } };
      if (existingEvent) await existingEvent.update(eventValues, { transaction });
      else await this.eventModel.create(eventValues as any, { transaction });
    });
    return { success: true, outcome, payment: await this.getAdminPayment(paymentId) };
  }

  private async recordEvent(event: Partial<PayOSPaymentEvent>) {
    await this.eventModel.create({ event_key: createHash('sha256').update(`${Date.now()}-${Math.random()}-${JSON.stringify(event)}`).digest('hex'), ...event } as any);
  }

  private safeWebhookData(payload: PayOSWebhook) {
    const data = payload.data || {};
    return { code: payload.code, success: payload.success, orderCode: data.orderCode, amount: data.amount, paymentLinkId: data.paymentLinkId, reference: data.reference, transactionDateTime: data.transactionDateTime, description: data.description, status: data.status };
  }

  private required(key: string) {
    const value = this.config.get<string>(key);
    if (!value) throw new ServiceUnavailableException(`Thiếu cấu hình ${key} ở backend.`);
    return value;
  }

  private sign(data: string, key: string) {
    return createHmac('sha256', key).update(data, 'utf8').digest('hex');
  }

  private toWebhookSignatureData(data: Record<string, unknown>) {
    return Object.keys(data).sort().map((key) => {
      const value = data[key];
      let normalized = '';
      if (value !== null && value !== undefined && value !== 'null' && value !== 'undefined') {
        normalized = Array.isArray(value)
          ? JSON.stringify(value.map((item) => item && typeof item === 'object' && !Array.isArray(item)
            ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
            : item))
          : typeof value === 'object'
            ? JSON.stringify(value)
            : String(value);
      }
      return `${key}=${normalized}`;
    }).join('&');
  }

  private safeCompare(expected: string, actual: string) {
    if (!/^[a-f\d]{64}$/i.test(actual)) return false;
    const expectedBuffer = Buffer.from(expected, 'hex');
    const actualBuffer = Buffer.from(actual, 'hex');
    return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
  }

  private isPayOSCheckoutUrl(value: unknown): value is string {
    if (typeof value !== 'string') return false;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname === 'pay.payos.vn';
    } catch {
      return false;
    }
  }
}
