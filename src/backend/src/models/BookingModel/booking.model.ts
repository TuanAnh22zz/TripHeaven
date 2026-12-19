// src/models/Booking.model.ts

import {
  Table,
  Column,
  Model,
  DataType,
  PrimaryKey,
  AutoIncrement,
  ForeignKey,
  BelongsTo,
  HasMany,
  CreatedAt,
} from 'sequelize-typescript';
import { User } from '../UserModel/user.model'
import { Tour } from '../TourModel/tour.model'
import { AiTourQuote } from '../AiTourModel/ai-tour-quote.model';
import { PayOSPayment } from '../PaymentModel/payos-payment.model';

export enum BookingStatus {
  Pending = 'pending',
  Confirmed = 'confirmed',
  Cancelled = 'cancelled',
  Completed = 'completed',
}

export enum PaymentMethod {
  Later = 'later',
  Bank = 'bank',
  PayOS = 'payos',
}

@Table({
  tableName: 'bookings',
  timestamps: true,
  createdAt: 'booking_date',
  updatedAt: false,
})
export class Booking extends Model<Booking> {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER)
  declare booking_id: number;

  // Người đặt tour
  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare user_id: number;

  // Tour trong danh mục
  @ForeignKey(() => Tour)
  @Column({ type: DataType.INTEGER, allowNull: true })
  declare tour_id: number | null;

  @Column({ type: DataType.STRING(15), allowNull: false, defaultValue: 'SYSTEM_TOUR' })
  declare booking_type: 'SYSTEM_TOUR' | 'AI_TOUR';

  @ForeignKey(() => AiTourQuote)
  @Column({ type: DataType.UUID })
  declare ai_tour_quote_id: string | null;

  @BelongsTo(() => AiTourQuote, { foreignKey: 'ai_tour_quote_id', onDelete: 'RESTRICT' })
  declare ai_tour_quote: AiTourQuote | null;

  // Ngày khách muốn đi (khách tự chọn)
  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare departure_date: string; // ví dụ: '2025-12-20'

  // Số lượng khách
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 })
  declare adults: number;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  declare children: number;

  // Tổng tiền (tính theo giá tour tại thời điểm đặt)
  @Column({ type: DataType.DECIMAL(15, 0), allowNull: false })
  declare total_price: number;

  // Thông tin người liên hệ (có thể khác với user đăng nhập)
  @Column({ type: DataType.STRING(255), allowNull: false })
  declare customer_name: string;

  @Column({ type: DataType.STRING(255), allowNull: false })
  declare customer_email: string;

  @Column({ type: DataType.STRING(20), allowNull: false })
  declare customer_phone: string;

  @Column({ type: DataType.TEXT })
  declare note?: string;

  @Column({
    type: DataType.ENUM(...Object.values(BookingStatus)),
    allowNull: false,
    defaultValue: BookingStatus.Pending,
  })
  declare status: BookingStatus;

  @CreatedAt
  @Column({ type: DataType.DATE, defaultValue: DataType.NOW })
  declare booking_date: Date;
  
  @Column({ type: DataType.STRING(50) }) // <<< THÊM TRƯỜNG PAYMENT METHOD (MỚI)
  declare payment_method: PaymentMethod;
  // Quan hệ
  @BelongsTo(() => User)
  declare user: User;

  @BelongsTo(() => Tour)
  declare tour: Tour;

  @HasMany(() => PayOSPayment, 'booking_id')
  declare payos_payments: PayOSPayment[];
}
