import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { TripDraft } from '../../modules/ai-tours/ai-tour-conversation.contract';

@Table({
  tableName: 'ai_tour_conversations',
  underscored: true,
  indexes: [
    { name: 'ai_tour_conversation_owner', fields: ['user_id', 'updated_at'] },
  ],
})
export class AiTourConversation extends Model {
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
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: {} })
  declare draft: TripDraft;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 })
  declare version: number;
  @Column({ type: DataType.UUID })
  declare jobId: string | null;
  @Column({ type: DataType.UUID })
  declare pendingKey: string | null;
  @Column({ type: DataType.DATE })
  declare pendingUntil: Date | null;
  declare updatedAt: Date;
}

@Table({
  tableName: 'ai_tour_messages',
  underscored: true,
  updatedAt: false,
  indexes: [
    {
      name: 'ai_tour_message_order',
      unique: true,
      fields: ['conversation_id', 'position'],
    },
  ],
})
export class AiTourMessage extends Model {
  @Column({
    type: DataType.UUID,
    primaryKey: true,
    defaultValue: DataType.UUIDV4,
  })
  declare id: string;
  @Column({
    type: DataType.UUID,
    allowNull: false,
    references: { model: 'ai_tour_conversations', key: 'id' },
    onDelete: 'CASCADE',
  })
  declare conversationId: string;
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare position: number;
  @Column({ type: DataType.STRING(12), allowNull: false })
  declare role: 'user' | 'assistant';
  @Column({ type: DataType.TEXT, allowNull: false })
  declare content: string;
}
