import { Controller, Delete, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { KnowledgeService } from './knowledge.service';

@Controller('knowledge')
@UseGuards(JwtAuthGuard, AdminGuard)
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Post('sync')
  sync() {
    return this.knowledgeService.syncKnowledge();
  }

  @Get()
  list() {
    return this.knowledgeService.listDocuments();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.knowledgeService.getDocument(id);
  }

  @Delete(':id')
  delete(@Param('id', ParseIntPipe) id: number) {
    return this.knowledgeService.deleteDocument(id);
  }
}
