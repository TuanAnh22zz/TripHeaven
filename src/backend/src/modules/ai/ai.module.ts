import { Module } from '@nestjs/common';
import { AI_PROVIDER } from './ai-provider.interface';
import { GeminiProviderService } from './gemini-provider.service';

@Module({
  providers: [GeminiProviderService, { provide: AI_PROVIDER, useExisting: GeminiProviderService }],
  exports: [AI_PROVIDER],
})
export class AiModule {}
