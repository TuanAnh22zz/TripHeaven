import { Module } from '@nestjs/common';
import { TourImagesService } from './tour-images.service';
import { TourImagesController } from './tour-images.controller';
import { SequelizeModule } from '@nestjs/sequelize';
import { TourImage } from 'src/models/TourModel/tour_image.model';


@Module({
  imports: [SequelizeModule.forFeature([TourImage])],
  controllers: [TourImagesController],
  providers: [TourImagesService],
})
export class TourImagesModule {}
