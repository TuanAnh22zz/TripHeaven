import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { ChatRateLimitGuard } from '../chat/chat-rate-limit.guard';
import { AiTourConversationService } from './ai-tour-conversation.service';

type Owner = { user: { user_id: number } };
const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('ai-tours/conversations')
@UseGuards(JwtAuthGuard)
export class AiTourConversationController {
  constructor(private readonly conversations: AiTourConversationService) {}

  @Get()
  latest(@Req() req: Owner) {
    return this.conversations.latest(req.user.user_id);
  }

  @Post()
  create(@Req() req: Owner, @Body() input: unknown) {
    return this.conversations.create(req.user.user_id, input);
  }

  @Get(':id')
  get(@Req() req: Owner, @Param('id', uuid) id: string) {
    return this.conversations.get(req.user.user_id, id);
  }

  @Post(':id/messages/:requestId')
  @UseGuards(ChatRateLimitGuard)
  send(
    @Req() req: Owner,
    @Param('id', uuid) id: string,
    @Param('requestId', uuid) requestId: string,
    @Body() input: unknown,
  ) {
    return this.conversations.send(req.user.user_id, id, requestId, input);
  }

  @Patch(':id/draft')
  patch(
    @Req() req: Owner,
    @Param('id', uuid) id: string,
    @Body() input: unknown,
  ) {
    return this.conversations.patch(req.user.user_id, id, input);
  }

  @Post(':id/confirm')
  @HttpCode(202)
  confirm(
    @Req() req: Owner,
    @Param('id', uuid) id: string,
    @Body() input: unknown,
  ) {
    return this.conversations.confirm(req.user.user_id, id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Owner, @Param('id', uuid) id: string) {
    return this.conversations.remove(req.user.user_id, id);
  }
}
