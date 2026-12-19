// src/booking/booking.controller.ts

import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Request,
  UseGuards,
  UnauthorizedException,
  Req,
} from '@nestjs/common';
import { BookingService } from './booking.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { JwtAuthGuard } from '../auth/guards/jwt.guard'; 

@Controller('booking')
@UseGuards(JwtAuthGuard) // BẮT BUỘC ĐĂNG NHẬP
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Post()
  create(@Body() createBookingDto: CreateBookingDto, @Req() req) {
    const user_id = req.user.user_id; 

    if (!user_id) {
        throw new UnauthorizedException('Không thể xác định User ID từ token.');
    }
    
    return this.bookingService.create(createBookingDto, user_id);
  }

  @Get('my-active')
  async getMyActive(@Request() req) {
    return this.bookingService.findActiveByUser(req.user.user_id);
  }

  @Get('my-bookings')
  async getMyBookings(@Request() req) {
    return this.bookingService.findAllByUser(req.user.user_id);
  }

  @Post(':id/payos-payment')
  createPayOSPayment(@Param('id') id: string, @Request() req) {
    return this.bookingService.createPayOSPayment(+id, req.user.user_id);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req) {
    return this.bookingService.findOne(+id, req.user.user_id);
  }

  @Delete(':id')
  async cancel(@Param('id') id: string, @Request() req) {
    return this.bookingService.cancel(+id, req.user.user_id);
  }
}
