import {
  AutoIncrement,
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from 'sequelize-typescript';
import { Booking } from '../BookingModel/booking.model';
import { PayOSPaymentEvent } from './payos-payment-event.model';

export type PayOSPaymentStatus = 'initiated' | 'pending' | 'succeeded' | 'failed' | 'cancelled' | 'expired' | 'review_required' | 'refunded' | 'partially_refunded';

@Table({
  tableName: 'payos_payment_transactions',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
})
export class PayOSPayment extends Model<PayOSPayment> {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER)
  declare payment_id: number;

  @ForeignKey(() => Booking)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare booking_id: number;

  @Column({ type: DataType.BIGINT, allowNull: false, unique: true })
  declare order_code: string;

  @Column({ type: DataType.STRING(100), allowNull: true, unique: true })
  declare payment_link_id: string | null;

  @Column({ type: DataType.DECIMAL(15, 0), allowNull: false })
  declare amount: string;

  @Column({ type: DataType.DECIMAL(15, 0), allowNull: false, defaultValue: 0 })
  declare refunded_amount: string;

  @Column({ type: DataType.STRING(3), allowNull: false, defaultValue: 'VND' })
  declare currency: string;

  @Column({ type: DataType.STRING(255), allowNull: true })
  declare description: string | null;

  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'initiated' })
  declare status: PayOSPaymentStatus;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare checkout_url: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare qr_code: string | null;

  @Column({ type: DataType.STRING(100), allowNull: true })
  declare transaction_reference: string | null;

  @Column({ type: DataType.STRING(255), allowNull: true })
  declare result_message: string | null;

  @Column({ type: DataType.STRING(255), allowNull: true })
  declare failure_reason: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare paid_at: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare cancelled_at: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare expired_at: Date | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @UpdatedAt
  @Column({ type: DataType.DATE, field: 'updated_at' })
  declare updated_at: Date;

  @BelongsTo(() => Booking, 'booking_id')
  declare booking: Booking;

  @HasMany(() => PayOSPaymentEvent, 'payment_id')
  declare events: PayOSPaymentEvent[];
}
