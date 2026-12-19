import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type {
  Candidate,
  DestinationRef,
  Draft,
  JobStatus,
  Revision,
  Task,
  TaskStatus,
  TourPlan,
  TourRequest,
} from '../../modules/ai-tours/ai-tour.contract';

import type { JobProgress } from '../../modules/ai-tours/ai-tour-progress';

@Table({ tableName: 'custom_tours', underscored: true })
export class CustomTour extends Model {
  declare createdAt: Date;
  declare updatedAt: Date;
  @Column({
    type: DataType.UUID,
    primaryKey: true,
    defaultValue: DataType.UUIDV4,
  })
  declare id: string;
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'user_id' },
    onDelete: 'CASCADE',
  })
  declare userId: number;
  @Column({ type: DataType.JSONB, allowNull: false })
  declare request: TourRequest;
  @Column({ type: DataType.JSONB, allowNull: false }) declare plan: TourPlan;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 })
  declare version: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare saved: boolean;
}

@Table({
  tableName: 'ai_tour_jobs',
  underscored: true,
  indexes: [
    {
      name: 'ai_tour_jobs_user_request_unique',
      unique: true,
      fields: ['user_id', 'request_key'],
    },
    { name: 'ai_tour_jobs_status_deadline', fields: ['status', 'deadline_at'] },
  ],
})
export class AiTourJob extends Model {
  declare createdAt: Date;
  declare updatedAt: Date;
  @Column({
    type: DataType.UUID,
    primaryKey: true,
    defaultValue: DataType.UUIDV4,
  })
  declare id: string;
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'user_id' },
    onDelete: 'CASCADE',
  })
  declare userId: number;
  @Column({ type: DataType.UUID, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.JSONB, allowNull: false })
  declare request: TourRequest;
  @Column({ type: DataType.JSONB, allowNull: false })
  declare destinations: DestinationRef[];
  @Column({ type: DataType.STRING(24), allowNull: false })
  declare status: JobStatus;
  @Column({ type: DataType.JSONB, allowNull: false }) declare tasks: Record<
    Task,
    TaskStatus
  >;
  @Column({
    type: DataType.JSONB,
    allowNull: false,
    defaultValue: { reports: {} },
  })
  declare progress: JobProgress;
  @Column({ type: DataType.STRING(24) }) declare stage: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 })
  declare attempt: number;
  @Column({ type: DataType.DATE, allowNull: false }) declare deadlineAt: Date;
  @Column({ type: DataType.DATE }) declare startedAt: Date | null;
  @Column({ type: DataType.DATE }) declare completedAt: Date | null;
  @Column({ type: DataType.STRING(64) }) declare executionId: string | null;
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] })
  declare candidates: Candidate[];
  @Column({ type: DataType.JSONB }) declare draft: Draft | null;
  @Column({ type: DataType.JSONB }) declare revision: Revision | null;
  @Column({ type: DataType.STRING(250) }) declare error: string | null;
  @Column({ type: DataType.UUID }) declare tourId: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare demo: boolean;
}
