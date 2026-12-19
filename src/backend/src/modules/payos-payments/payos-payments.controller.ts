import { Body, Controller, Get, HttpCode, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { PayOSPaymentsService } from './payos-payments.service';

@Controller('payments/payos')
export class PayOSPaymentsController {
  constructor(private readonly payosPayments: PayOSPaymentsService) {}

  @Post('webhook')
  @HttpCode(200)
  webhook(@Body() body: Record<string, unknown>) {
    return this.payosPayments.handleWebhook(body);
  }
}

@Controller('booking/payos-payment')
@UseGuards(JwtAuthGuard)
export class PayOSPaymentStatusController {
  constructor(private readonly payosPayments: PayOSPaymentsService) {}

  @Get(':orderCode')
  status(@Param('orderCode') orderCode: string, @Request() req) {
    return this.payosPayments.getPaymentStatus(orderCode, req.user.user_id);
  }
}

@Controller('admin/payments')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminPayOSPaymentsController {
  constructor(private readonly payosPayments: PayOSPaymentsService) {}

  @Get('statistics')
  statistics() { return this.payosPayments.getAdminPaymentStatistics(); }

  @Get()
  list(@Query() query: Record<string, any>) { return this.payosPayments.listAdminPayments(query); }

  @Get(':id')
  detail(@Param('id') id: string) { return this.payosPayments.getAdminPayment(Number(id)); }

  @Post(':id/reconcile')
  reconcile(@Param('id') id: string) { return this.payosPayments.reconcileAdminPayment(Number(id)); }
}
