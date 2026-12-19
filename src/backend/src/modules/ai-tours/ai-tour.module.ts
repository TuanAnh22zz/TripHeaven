import {
  AiTourConversation,
  AiTourMessage,
} from '../../models/AiTourModel/ai-tour-conversation.model';
import { AiTourConversationController } from './ai-tour-conversation.controller';
import { AiTourConversationService } from './ai-tour-conversation.service';
import { AiTourConversationAgent } from './ai-tour-conversation-agent';
import { AiTourGroundingService } from './ai-tour-grounding.service';
import { AiTourGroundingController } from './ai-tour-grounding.controller';
import { Booking } from '../../models/BookingModel/booking.model';
import { AiTourQuote } from '../../models/AiTourModel/ai-tour-quote.model';
import { AiTourQuotesService } from './ai-tour-quotes.service';
import {
  AdminAiTourQuotesController,
  AiTourQuotesController,
} from './ai-tour-quotes.controller';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AiTourJob, CustomTour } from '../../models/AiTourModel/ai-tour.model';
import { Destination } from '../../models/TourModel/destination.model';
import { Tour } from '../../models/TourModel/tour.model';
import { AiModule } from '../ai/ai.module';
import { AiTourAgents } from './ai-tour-agents';
import {
  AiTourController,
  AiTourWorkflowController,
} from './ai-tour.controller';
import { AiTourResearchService } from './ai-tour-research.service';
import { AiTourService } from './ai-tour.service';
import { AiTourRouteService } from './ai-tour-route.service';
import { ChatRateLimitGuard } from '../chat/chat-rate-limit.guard';

@Module({
  imports: [
    SequelizeModule.forFeature([
      AiTourJob,
      CustomTour,
      Destination,
      Tour,
      AiTourConversation,
      AiTourMessage,
      AiTourQuote,
      Booking,
    ]),
    AiModule,
  ],
  controllers: [
    AdminAiTourQuotesController,
    AiTourQuotesController,
    AiTourGroundingController,
    AiTourConversationController,
    AiTourController,
    AiTourWorkflowController,
  ],
  providers: [
    AiTourQuotesService,
    AiTourGroundingService,
    AiTourConversationService,
    AiTourConversationAgent,
    AiTourService,
    AiTourResearchService,
    AiTourRouteService,
    AiTourAgents,
    ChatRateLimitGuard,
  ],
})
export class AiTourModule {}
