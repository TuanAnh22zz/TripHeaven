import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { AiTourService } from './ai-tour.service';

type Owner = { user: { user_id: number } };
const uuid = new ParseUUIDPipe({ version: '4' });

function requestKey(value: string | undefined) {
  if (
    !value ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new BadRequestException('Cần mã Idempotency-Key hợp lệ.');
  }
  return value.toLowerCase();
}

@Controller('ai-tours')
export class AiTourController {
  constructor(private readonly tours: AiTourService) {}

  @Get('configuration')
  configuration() {
    return this.tours.configuration();
  }

  @UseGuards(JwtAuthGuard)
  @Post('generate')
  @HttpCode(202)
  generate(
    @Req() req: Owner,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: unknown,
  ) {
    return this.tours.generate(req.user.user_id, requestKey(key), body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('jobs/:id')
  job(@Req() req: Owner, @Param('id', uuid) id: string) {
    return this.tours.getJob(req.user.user_id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('jobs/:id/retry')
  @HttpCode(202)
  retry(@Req() req: Owner, @Param('id', uuid) id: string) {
    return this.tours.retry(req.user.user_id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('jobs/:id/cancel')
  @HttpCode(200)
  cancel(@Req() req: Owner, @Param('id', uuid) id: string) {
    return this.tours.cancel(req.user.user_id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  list(@Req() req: Owner) {
    return this.tours.list(req.user.user_id);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  get(@Req() req: Owner, @Param('id', uuid) id: string) {
    return this.tours.getTour(req.user.user_id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  edit(
    @Req() req: Owner,
    @Param('id', uuid) id: string,
    @Body() body: unknown,
  ) {
    return this.tours.editTour(req.user.user_id, id, body);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  remove(@Req() req: Owner, @Param('id', uuid) id: string) {
    return this.tours.removeTour(req.user.user_id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/regenerate')
  @HttpCode(202)
  revise(
    @Req() req: Owner,
    @Param('id', uuid) id: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: unknown,
  ) {
    return this.tours.revise(req.user.user_id, id, requestKey(key), body);
  }
}

@Controller('internal/ai-tours/jobs')
export class AiTourWorkflowController {
  constructor(private readonly tours: AiTourService) {}

  @Post(':id/step')
  @HttpCode(200)
  step(
    @Param('id', uuid) id: string,
    @Headers('x-tripheaven-job-token') token: string | undefined,
    @Body() body: unknown,
  ) {
    return this.tours.workflowStep(
      id,
      typeof token === 'string' ? token : '',
      body,
    );
  }
}
