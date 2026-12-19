import { BadRequestException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { Op } from 'sequelize';
import { PayOSPaymentsService } from './payos-payments.service';

const checksum = 'unit-test-checksum';
const signed = (data: Record<string, unknown>) => createHmac('sha256', checksum)
  .update(Object.keys(data).sort().map((key) => `${key}=${data[key] ?? ''}`).join('&'))
  .digest('hex');

describe('PayOSPaymentsService webhook', () => {
  const transaction: any = { LOCK: { UPDATE: 'UPDATE' } };
  let payment: any;
  let booking: any;
  let eventModel: any;
  let service: PayOSPaymentsService;

  beforeEach(() => {
    payment = { payment_id: 7, booking_id: 12, order_code: '12345', amount: '250000', payment_link_id: 'link-1', status: 'pending', update: jest.fn(async function (this: any, values) { Object.assign(this, values); }) };
    booking = { booking_id: 12, total_price: '250000', status: 'pending', update: jest.fn(async function (this: any, values) { Object.assign(this, values); }) };
    eventModel = { findOne: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({}) };
    const paymentModel: any = {
      sequelize: { transaction: jest.fn(async (callback) => callback(transaction)) },
      findOne: jest.fn().mockResolvedValue(payment),
    };
    const bookingModel: any = { findByPk: jest.fn().mockResolvedValue(booking) };
    const config: any = { get: jest.fn((key) => key === 'PAYOS_CHECKSUM_KEY' ? checksum : undefined) };
    service = new PayOSPaymentsService(config, paymentModel, bookingModel, eventModel);
  });

  it('rejects invalid signatures before looking up a payment', async () => {
    const paymentModel = (service as any).paymentModel;
    await expect(service.handleWebhook({ code: '00', success: true, data: { orderCode: 12345, amount: 250000 }, signature: 'invalid' })).rejects.toBeInstanceOf(BadRequestException);
    expect(paymentModel.findOne).not.toHaveBeenCalled();
  });

  it('records a valid signed webhook for an unknown order without confirming anything', async () => {
    (service as any).paymentModel.findOne.mockResolvedValueOnce(null);
    const data = { orderCode: 99999, amount: 250000, code: '00' };
    const result = await service.handleWebhook({ code: '00', success: true, data, signature: signed(data) });
    expect(result.outcome).toBe('unknown_order');
    expect(eventModel.create).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'unknown_order', order_code: '99999' }), { transaction });
    expect(booking.update).not.toHaveBeenCalled();
  });

  it('confirms a matching payment and booking once, and acknowledges the repeated webhook', async () => {
    const data = { orderCode: 12345, amount: 250000, paymentLinkId: 'link-1', reference: 'ref-9', code: '00' };
    const payload = { code: '00', success: true, data, signature: signed(data) };
    const first = await service.handleWebhook(payload);
    expect(first.outcome).toBe('succeeded');
    expect(payment.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'succeeded', transaction_reference: 'ref-9', paid_at: expect.any(Date) }), { transaction });
    expect(booking.update).toHaveBeenCalledWith({ status: 'confirmed' }, { transaction });

    eventModel.findOne.mockResolvedValueOnce({ event_id: '1' });
    const repeated = await service.handleWebhook(payload);
    expect(repeated.outcome).toBe('duplicate');
    expect(booking.update).toHaveBeenCalledTimes(1);
  });

  it('moves amount mismatches to review instead of confirming the booking', async () => {
    const data = { orderCode: 12345, amount: 1, code: '00' };
    const result = await service.handleWebhook({ code: '00', success: true, data, signature: signed(data) });
    expect(result.outcome).toBe('review_required');
    expect(payment.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'review_required' }), { transaction });
    expect(booking.update).not.toHaveBeenCalled();
  });

  it('searches BIGINT order codes with exact numeric equality, not ILIKE', async () => {
    const findAndCountAll = jest.fn().mockResolvedValue({ rows: [], count: 0 });
    (service as any).paymentModel.findAndCountAll = findAndCountAll;
    await service.listAdminPayments({ search: '179561633684276', page: '1', limit: '15' });
    const where = findAndCountAll.mock.calls[0][0].where;
    const terms = where[Op.or];
    expect(terms).toContainEqual({ order_code: 179561633684276 });
    expect(terms.some((term: any) => term.order_code?.[Op.iLike])).toBe(false);
    expect(findAndCountAll.mock.calls[0][0].include[0].required).toBe(false);
  });
});
