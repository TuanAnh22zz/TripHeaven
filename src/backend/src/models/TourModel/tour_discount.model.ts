import {
  AutoIncrement,
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from 'sequelize-typescript';
import { Tour } from './tour.model';

@Table({
  tableName: 'tour_discounts',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
})
export class TourDiscount extends Model<TourDiscount> {
  @PrimaryKey
  @AutoIncrement
  @Column({ type: DataType.INTEGER })
  discount_id: number;

  @ForeignKey(() => Tour)
  @Column({ type: DataType.INTEGER, allowNull: false, unique: true })
  tour_id: number;

  @Column({ type: DataType.DECIMAL(5, 2), allowNull: false, defaultValue: 0 })
  discount_percent: number;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  is_active: boolean;

  @BelongsTo(() => Tour)
  tour: Tour;
}
