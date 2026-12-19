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
import { User } from '../UserModel/user.model';
import { ChatMessage } from './chat-message.model';

@Table({ tableName: 'chat_conversations', timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' })
export class ChatConversation extends Model<ChatConversation> {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER)
  declare conversation_id: number;

  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER, allowNull: true })
  declare user_id: number | null;

  @Column({ type: DataType.STRING(64), allowNull: true })
  declare guest_token_hash: string | null;

  @Column({ type: DataType.STRING(160), allowNull: false, defaultValue: 'Cuộc trò chuyện mới' })
  declare title: string;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @UpdatedAt
  @Column({ type: DataType.DATE, field: 'updated_at' })
  declare updated_at: Date;

  @BelongsTo(() => User, 'user_id')
  declare user: User;

  @HasMany(() => ChatMessage, 'conversation_id')
  declare messages: ChatMessage[];
}
