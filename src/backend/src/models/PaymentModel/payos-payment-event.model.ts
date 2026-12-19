import { AutoIncrement, BelongsTo, Column, CreatedAt, DataType, ForeignKey, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { PayOSPayment } from './payos-payment.model';

@Table({ tableName: 'payos_payment_events', timestamps: true, createdAt: 'created_at', updatedAt: false })
export class PayOSPaymentEvent extends Model<PayOSPaymentEvent> {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.BIGINT)
  declare event_id: string;

  @ForeignKey(() => PayOSPayment)
  @Column({ type: DataType.INTEGER, allowNull: true })
  declare payment_id: number | null;

  @Column({ type: DataType.STRING(100), allowNull: false, unique: true })
  declare event_key: string;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare event_type: string;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare outcome: string;

  @Column({ type: DataType.BIGINT, allowNull: true })
  declare order_code: string | null;

  @Column({ type: DataType.STRING(100), allowNull: true })
  declare transaction_reference: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare note: string | null;

  @Column({ type: DataType.JSONB, allowNull: true })
  declare safe_data: Record<string, unknown> | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @BelongsTo(() => PayOSPayment, 'payment_id')
  declare payment: PayOSPayment;
}
