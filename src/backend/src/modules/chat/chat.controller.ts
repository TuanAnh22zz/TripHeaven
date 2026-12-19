import { Controller, Delete, Get, Headers, Param, ParseIntPipe, Post, Req, Res, UseGuards, Body } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ChatService } from './chat.service';
import { OptionalJwtGuard } from './optional-jwt.guard';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { ChatRateLimitGuard } from './chat-rate-limit.guard';

type ChatRequest = Request & { user?: { user_id?: number } };

@Controller('chat')
@UseGuards(OptionalJwtGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('conversations')
  @UseGuards(ChatRateLimitGuard)
  create(
    @Body() dto: CreateConversationDto,
    @Req() request: ChatRequest,
    @Headers('x-chat-guest-token') guestToken?: string,
  ) {
    return this.chatService.createConversation(request.user?.user_id, dto.title, guestToken);
  }

  @Get('conversations')
  list(@Req() request: ChatRequest, @Headers('x-chat-guest-token') guestToken?: string) {
    return this.chatService.listConversations(request.user?.user_id, guestToken);
  }

  @Get('conversations/:id')
  get(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: ChatRequest,
    @Headers('x-chat-guest-token') guestToken?: string,
  ) {
    return this.chatService.getConversation(id, request.user?.user_id, guestToken);
  }

  @Delete('conversations/:id')
  delete(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: ChatRequest,
    @Headers('x-chat-guest-token') guestToken?: string,
  ) {
    return this.chatService.deleteConversation(id, request.user?.user_id, guestToken);
  }

  @Post('conversations/:id/messages')
  @UseGuards(ChatRateLimitGuard)
  async send(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendMessageDto,
    @Req() request: ChatRequest,
    @Res() response: Response,
    @Headers('x-chat-guest-token') guestToken?: string,
  ) {
    response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache, no-transform');
    response.setHeader('Connection', 'keep-alive');
    response.flushHeaders?.();

    const subscription = this.chatService
      .streamMessage(id, dto.message, request.user?.user_id, guestToken)
      .subscribe({
        next: (event) => response.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`),
        error: () => response.write(`event: chat_error\ndata: ${JSON.stringify({ message: 'Không thể xử lý tin nhắn lúc này.' })}\n\n`),
        complete: () => response.end(),
      });

    response.on('close', () => subscription.unsubscribe());
  }
}
