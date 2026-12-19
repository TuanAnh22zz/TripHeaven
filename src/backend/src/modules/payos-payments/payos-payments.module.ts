import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Booking } from '../../models/BookingModel/booking.model';
import { PayOSPayment } from '../../models/PaymentModel/payos-payment.model';
import { PayOSPaymentEvent } from '../../models/PaymentModel/payos-payment-event.model';
import { AdminPayOSPaymentsController, PayOSPaymentsController, PayOSPaymentStatusController } from './payos-payments.controller';
import { PayOSPaymentsService } from './payos-payments.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [SequelizeModule.forFeature([Booking, PayOSPayment, PayOSPaymentEvent]), AuthModule],
  controllers: [PayOSPaymentsController, PayOSPaymentStatusController, AdminPayOSPaymentsController],
  providers: [PayOSPaymentsService],
  exports: [PayOSPaymentsService],
})
export class PayOSPaymentsModule {}
