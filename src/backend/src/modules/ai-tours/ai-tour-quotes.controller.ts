import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { AiTourQuotesService } from './ai-tour-quotes.service';

type UserReq = { user: { user_id: number } };
const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('ai-tours/quotes')
@UseGuards(JwtAuthGuard)
export class AiTourQuotesController {
  constructor(private readonly quotes: AiTourQuotesService) {}

  @Get('tour/:id')
  get(@Req() req: UserReq, @Param('id', uuid) id: string) {
    return this.quotes.get(req.user.user_id, id);
  }

  @Post('tour/:id')
  request(
    @Req() req: UserReq,
    @Param('id', uuid) id: string,
    @Body() input: unknown,
  ) {
    return this.quotes.request(req.user.user_id, id, input);
  }

  @Post(':id/booking')
  book(
    @Req() req: UserReq,
    @Param('id', uuid) id: string,
    @Body() input: unknown,
  ) {
    return this.quotes.book(req.user.user_id, id, input);
  }
}

@Controller('admin/ai-tour-quotes')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminAiTourQuotesController {
  constructor(private readonly quotes: AiTourQuotesService) {}
  @Get()
  list(@Query('status') status: unknown) {
    return this.quotes.adminList(status);
  }
  @Get(':id')
  get(@Param('id', uuid) id: string) {
    return this.quotes.adminGet(id);
  }
  @Post(':id/review')
  review(
    @Req() req: UserReq,
    @Param('id', uuid) id: string,
    @Body() input: unknown,
  ) {
    return this.quotes.review(req.user.user_id, id, input);
  }
}
