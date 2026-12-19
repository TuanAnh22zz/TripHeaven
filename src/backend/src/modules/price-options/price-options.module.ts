import { Module } from '@nestjs/common';
import { PriceOptionsService } from './price-options.service';
import { PriceOptionsController } from './price-options.controller';
import { SequelizeModule } from '@nestjs/sequelize';
import { PriceOption } from 'src/models/TourModel/price.model.';

@Module({
  imports: [SequelizeModule.forFeature([PriceOption])], 
  controllers: [PriceOptionsController],
  providers: [PriceOptionsService],
})
export class PriceOptionsModule {}
