import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthModule } from '../auth/auth.module';
import { AiModule } from '../ai/ai.module';
import { Blog } from '../../models/BlogModel/blog.model';
import { Categories } from '../../models/BlogModel/categories.model';
import { Tags } from '../../models/BlogModel/tags.model';
import { Destination } from '../../models/TourModel/destination.model';
import { Itinerary } from '../../models/TourModel/itinerary.model';
import { PriceOption } from '../../models/TourModel/price.model.';
import { Tour } from '../../models/TourModel/tour.model';
import { TourDiscount } from '../../models/TourModel/tour_discount.model';
import { TourImage } from '../../models/TourModel/tour_image.model';
import { TourType } from '../../models/TourModel/tour_types.model';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeService } from './knowledge.service';

@Module({
  imports: [
    AuthModule,
    AiModule,
    SequelizeModule.forFeature([Blog, Categories, Tags, Tour, Destination, TourType, TourImage, Itinerary, PriceOption, TourDiscount]),
  ],
  controllers: [KnowledgeController],
  providers: [KnowledgeService],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
