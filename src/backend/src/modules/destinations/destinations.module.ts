import { Module } from '@nestjs/common';
import { DestinationsService } from './destinations.service';
import { DestinationsController } from './destinations.controller';
import { SequelizeModule } from '@nestjs/sequelize';
import { Destination } from 'src/models/TourModel/destination.model';

@Module({
  imports: [SequelizeModule.forFeature([Destination])], 
  controllers: [DestinationsController],
  providers: [DestinationsService],
})
export class DestinationsModule {}
