import { Module } from '@nestjs/common';
import { TourTypesService } from './tour-types.service';
import { TourTypesController } from './tour-types.controller';
import { SequelizeModule } from '@nestjs/sequelize';
import { TourType } from 'src/models/TourModel/tour_types.model';

@Module({
  imports: [SequelizeModule.forFeature([TourType])], 
  controllers: [TourTypesController],
  providers: [TourTypesService],
})
export class TourTypesModule {}
