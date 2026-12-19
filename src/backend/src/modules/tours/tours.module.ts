import { Module } from '@nestjs/common';
import { ToursService } from './tours.service';
import { ToursController } from './tours.controller';
import { SequelizeModule } from '@nestjs/sequelize';
import { Tour } from 'src/models/TourModel/tour.model';
import { TourDestination } from 'src/models/TourModel/tour_destination.model';
import { Destination } from 'src/models/TourModel/destination.model';
import { TourDiscount } from 'src/models/TourModel/tour_discount.model';

@Module({
  imports: [SequelizeModule.forFeature([Tour, TourDestination, Destination, TourDiscount])], 
  controllers: [ToursController],
  providers: [ToursService],
})
export class ToursModule {}
