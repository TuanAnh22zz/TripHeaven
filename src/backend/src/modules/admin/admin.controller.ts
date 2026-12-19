import { Controller, Get, Param, ParseIntPipe, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { AdminService, type AdminListQuery } from './admin.service';

@Controller('admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('session')
  session(@Req() request: { user: { username: string } }) {
    return { username: request.user.username };
  }

  @Get('dashboard')
  dashboard() {
    return this.admin.dashboard();
  }

  @Get('bookings')
  bookings(@Query() query: AdminListQuery) {
    return this.admin.bookings(query);
  }

  @Get('bookings/:id')
  booking(@Param('id', ParseIntPipe) id: number) {
    return this.admin.booking(id);
  }

  @Get('users')
  users(@Query() query: AdminListQuery) {
    return this.admin.users(query);
  }
}
