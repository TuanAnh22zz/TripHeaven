import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type {
  Candidate,
  ServiceCategory,
} from '../../modules/ai-tours/ai-tour.contract';

export type QuoteStatus =
  | 'PENDING_REVIEW'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'SUPERSEDED';
export type QuoteLine = {
  category: ServiceCategory | 'service_fee' | 'tax';
  serviceRef?: string;
  label: string;
  amount: number;
  evidence: string;
};

@Table({
  tableName: 'ai_tour_quotes',
  underscored: true,
  indexes: [
    {
      name: 'ai_tour_quote_revision_unique',
      unique: true,
      fields: ['tour_id', 'version'],
    },
  ],
})
export class AiTourQuote extends Model {
  @Column({
    type: DataType.UUID,
    primaryKey: true,
    defaultValue: DataType.UUIDV4,
  })
  declare id: string;
  @Column({
    type: DataType.UUID,
    allowNull: false,
    references: { model: 'custom_tours', key: 'id' },
    onDelete: 'CASCADE',
  })
  declare tourId: string;
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'user_id' },
    onDelete: 'CASCADE',
  })
  declare userId: number;
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare tourVersion: number;
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare version: number;
  @Column({ type: DataType.STRING(120), allowNull: false })
  declare tourTitle: string;
  @Column({ type: DataType.STRING(20), allowNull: false })
  declare status: QuoteStatus;
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] })
  declare snapshots: Candidate[];
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] })
  declare lines: QuoteLine[];
  @Column({ type: DataType.DECIMAL(15, 0) })
  declare total: number | null;
  @Column({ type: DataType.STRING(3), allowNull: false, defaultValue: 'VND' })
  declare currency: 'VND';
  @Column({ type: DataType.DATE })
  declare expiresAt: Date | null;
  @Column({ type: DataType.INTEGER })
  declare reviewerId: number | null;
  @Column({ type: DataType.STRING(500) })
  declare reviewNote: string | null;
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] })
  declare audit: { action: string; actor: number; at: string }[];
}
