import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { AiTourGroundingService } from './ai-tour-grounding.service';

@Controller('ai-tours/research')
@UseGuards(JwtAuthGuard)
export class AiTourGroundingController {
  constructor(private readonly grounding: AiTourGroundingService) {}

  @Get('configuration')
  configuration() {
    return { enabled: this.grounding.enabled };
  }

  @Post(':id')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async research(
    @Req() req: { user: { user_id: number } },
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() input: unknown,
  ) {
    return {
      result: await this.grounding.research(req.user.user_id, id, input),
    };
  }
}
