import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthModule } from '../auth/auth.module';
import { AiModule } from '../ai/ai.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { ChatConversation } from '../../models/ChatModel/chat-conversation.model';
import { ChatMessage } from '../../models/ChatModel/chat-message.model';
import { Tour } from '../../models/TourModel/tour.model';
import { Destination } from '../../models/TourModel/destination.model';
import { Itinerary } from '../../models/TourModel/itinerary.model';
import { PriceOption } from '../../models/TourModel/price.model.';
import { TourDiscount } from '../../models/TourModel/tour_discount.model';
import { TourImage } from '../../models/TourModel/tour_image.model';
import { TourType } from '../../models/TourModel/tour_types.model';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { OptionalJwtGuard } from './optional-jwt.guard';
import { ChatRateLimitGuard } from './chat-rate-limit.guard';

@Module({
  imports: [
    AuthModule,
    AiModule,
    KnowledgeModule,
    SequelizeModule.forFeature([ChatConversation, ChatMessage, Tour, Destination, Itinerary, PriceOption, TourDiscount, TourImage, TourType]),
  ],
  controllers: [ChatController],
  providers: [ChatService, OptionalJwtGuard, ChatRateLimitGuard],
})
export class ChatModule {}
