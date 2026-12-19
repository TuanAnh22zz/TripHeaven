import { Module } from '@nestjs/common';
import { BookingService } from './booking.service';
import { BookingController } from './booking.controller';
import { SequelizeModule } from '@nestjs/sequelize';
import { Booking } from 'src/models/BookingModel/booking.model';
import { Tour } from 'src/models/TourModel/tour.model';
import { PriceOption } from 'src/models/TourModel/price.model.';
import { TourDiscount } from 'src/models/TourModel/tour_discount.model';
import { PayOSPayment } from '../../models/PaymentModel/payos-payment.model';
import { PayOSPaymentsModule } from '../payos-payments/payos-payments.module';

@Module({
  imports: [SequelizeModule.forFeature([Booking, Tour, PriceOption, TourDiscount, PayOSPayment]), PayOSPaymentsModule],
  controllers: [BookingController],
  providers: [BookingService],
})
export class BookingModule {}
