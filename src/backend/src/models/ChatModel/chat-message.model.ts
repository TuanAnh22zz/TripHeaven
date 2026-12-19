import {
  AutoIncrement,
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from 'sequelize-typescript';
import { ChatConversation } from './chat-conversation.model';

export type ChatMessageRole = 'user' | 'assistant';

@Table({ tableName: 'chat_messages', timestamps: true, createdAt: 'created_at', updatedAt: false })
export class ChatMessage extends Model<ChatMessage> {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER)
  declare message_id: number;

  @ForeignKey(() => ChatConversation)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare conversation_id: number;

  @Column({ type: DataType.STRING(16), allowNull: false })
  declare role: ChatMessageRole;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare content: string;

  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] })
  declare sources: Record<string, unknown>[];

  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] })
  declare tour_cards: Record<string, unknown>[];

  @Column({ type: DataType.STRING(100), allowNull: true })
  declare model: string | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @BelongsTo(() => ChatConversation, 'conversation_id')
  declare conversation: ChatConversation;
}
