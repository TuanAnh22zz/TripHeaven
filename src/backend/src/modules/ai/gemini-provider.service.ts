import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { Readable } from 'stream';
import { StringDecoder } from 'string_decoder';
import { AiProvider } from './ai-provider.interface';

export function fitEmbeddingVectors(vectors: number[][], dimensions: number): number[][] {
  return vectors.map((vector) => {
    if (vector.length === dimensions) return vector;
    if (vector.length !== 3072 || dimensions >= 3072) return vector;
    const prefix = vector.slice(0, dimensions);
    const norm = Math.sqrt(prefix.reduce((sum, value) => sum + value * value, 0));
    return norm > 0 ? prefix.map((value) => value / norm) : prefix;
  });
}

async function readGeminiHttpError(error: unknown): Promise<{ status?: number; message: string }> {
  if (!axios.isAxiosError(error)) {
    return { message: error instanceof Error ? error.message : 'Unknown Gemini request error' };
  }
  const status = error.response?.status;
  let body: any = error.response?.data;
  if (body instanceof Readable) {
    let text = '';
    const decoder = new StringDecoder('utf8');
    for await (const chunk of body) {
      text += Buffer.isBuffer(chunk) ? decoder.write(chunk) : String(chunk);
      if (text.length >= 8192) break;
    }
    text += decoder.end();
    try { body = JSON.parse(text.slice(0, 8192)); } catch { body = text.slice(0, 8192); }
  }
  const providerError = body?.error;
  const message = typeof providerError?.message === 'string'
    ? providerError.message
    : typeof body === 'string' && body.trim()
      ? body.trim()
      : error.message;
  return { status, message: String(message || 'Unknown Gemini request error') };
}

@Injectable()
export class GeminiProviderService implements AiProvider, OnModuleInit {
  private readonly logger = new Logger(GeminiProviderService.name);
  private readonly http: AxiosInstance;
  private readonly apiKey: string;
  private readonly chatModel: string;
  private readonly embeddingModel: string;
  private readonly embeddingDimensions: number;
  private readonly streamIdleTimeoutMs: number;
  private loggedDimensionFallback = false;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('GEMINI_API_KEY') || '';
    this.chatModel = config.get<string>('GEMINI_MODEL') || '';
    this.embeddingModel = (config.get<string>('GEMINI_EMBEDDING_MODEL') || 'gemini-embedding-001').replace(/^models\//, '');
    this.embeddingDimensions = Number(config.get<string>('GEMINI_EMBEDDING_DIMENSIONS') || 1536);
    this.streamIdleTimeoutMs = Number(config.get<string>('AI_STREAM_IDLE_TIMEOUT_MS') || 30000);
    this.http = axios.create({
      baseURL: 'https://generativelanguage.googleapis.com/v1beta',
      timeout: Number(config.get<string>('AI_REQUEST_TIMEOUT_MS') || 45000),
      headers: {
        ...(this.apiKey ? { 'x-goog-api-key': this.apiKey } : {}),
        'Content-Type': 'application/json',
      },
    });
  }

  onModuleInit() {
    this.logger.log(`Gemini models configured: chat=${this.chatModel || 'unset'}, embedding=${this.embeddingModel}:${this.embeddingDimensions}`);
  }

  get modelName(): string {
    return this.chatModel;
  }

  get embeddingModelName(): string {
    return `${this.embeddingModel}:${this.embeddingDimensions}`;
  }

  async embedMany(
    inputs: string[],
    taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY',
  ): Promise<number[][]> {
    if (!inputs.length) return [];
    this.assertConfigured();
    if (this.embeddingModel !== 'gemini-embedding-001') {
      throw new ServiceUnavailableException('Provider hiện cấu hình task retrieval cho gemini-embedding-001; hãy dùng model này hoặc bổ sung adapter riêng cho model khác.');
    }
    if (this.embeddingDimensions !== 1536) {
      throw new ServiceUnavailableException('GEMINI_EMBEDDING_DIMENSIONS phải là 1536 để khớp với cột knowledge_chunks.embedding VECTOR(1536).');
    }
    try {
      const modelPath = `models/${this.embeddingModel}`;
      const { data } = await this.http.post(`/models/${this.embeddingModel}:batchEmbedContents`, {
        requests: inputs.map((text) => ({
          model: modelPath,
          content: { parts: [{ text }] },
          embedContentConfig: {
            taskType,
            outputDimensionality: this.embeddingDimensions,
          },
        })),
      });
      const embeddings = Array.isArray(data?.embeddings) ? data.embeddings : [];
      const rawVectors = embeddings.map((item: { values?: number[]; embedding?: { values?: number[] } }) =>
        item.values || item.embedding?.values || [],
      );
      const vectors = fitEmbeddingVectors(rawVectors, this.embeddingDimensions);
      if (!this.loggedDimensionFallback && rawVectors.some((vector: number[]) => vector.length === 3072 && this.embeddingDimensions < 3072)) {
        this.logger.warn(`Gemini returned 3072-dimensional embeddings; truncating and L2-normalizing to ${this.embeddingDimensions} dimensions to match pgvector.`);
        this.loggedDimensionFallback = true;
      }
      if (vectors.length !== inputs.length || vectors.some((vector: number[]) =>
        vector.length !== this.embeddingDimensions || !vector.every(Number.isFinite) || !vector.some((value) => value !== 0))) {
        const returnedDimensions = vectors.map((vector: number[]) => vector.length).join(',') || 'none';
        const itemFields = embeddings[0] && typeof embeddings[0] === 'object'
          ? Object.keys(embeddings[0]).join(',')
          : 'none';
        const responseFields = data && typeof data === 'object' ? Object.keys(data).join(',') : 'non-object';
        throw new Error(
          `Unexpected embedding shape (expected ${inputs.length} vectors x ${this.embeddingDimensions}; received ${vectors.length}; dimensions ${returnedDimensions}; response fields ${responseFields}; item fields ${itemFields}).`,
        );
      }
      return vectors;
    } catch (error) {
      const apiError = axios.isAxiosError(error) ? error.response?.data?.error : undefined;
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      const detail = typeof apiError?.message === 'string'
        ? apiError.message
        : error instanceof Error
          ? error.message
          : 'Unknown Gemini embedding error';
      const safeDetail = this.apiKey ? detail.split(this.apiKey).join('[REDACTED]') : detail;
      this.logger.error(`Gemini embedding request failed${status ? ` (HTTP ${status})` : ''}: ${safeDetail}`);
      throw new ServiceUnavailableException('Gemini không thể tạo embedding. Kiểm tra API key, model và giới hạn sử dụng.');
    }
  }

  async *streamAnswer(
    system: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    question: string,
  ): AsyncGenerator<string> {
    this.assertConfigured();
    const transcript = [
      ...history.map((item) => `${item.role === 'user' ? 'Khách' : 'Trợ lý'}: ${item.content}`),
      `Khách: ${question}`,
    ].join('\n');

    const requestBody = {
      model: this.chatModel,
      input: transcript,
      system_instruction: system,
      stream: true,
      store: false,
      generation_config: { temperature: 0.2 },
    };
    let response;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        response = await this.http.post('/interactions', requestBody, { responseType: 'stream' });
        break;
      } catch (error) {
        const providerError = await readGeminiHttpError(error);
        const safeDetail = this.apiKey ? providerError.message.split(this.apiKey).join('[REDACTED]') : providerError.message;
        const transient = providerError.status === 429 || (providerError.status !== undefined && providerError.status >= 500) || providerError.status === undefined;
        if (transient && attempt === 0) {
          this.logger.warn(`Gemini stream request failed${providerError.status ? ` (HTTP ${providerError.status})` : ''}; retrying once. ${safeDetail.slice(0, 300)}`);
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }
        this.logger.error(`Gemini stream request failed${providerError.status ? ` (HTTP ${providerError.status})` : ''}: ${safeDetail.slice(0, 500)}`);
        if (providerError.status === 429) throw new ServiceUnavailableException('Gemini đang giới hạn hoặc quá tải yêu cầu. Vui lòng thử lại sau ít phút.');
        if (providerError.status !== undefined && providerError.status >= 500) throw new ServiceUnavailableException('Dịch vụ Gemini đang tạm thời quá tải. Vui lòng thử lại sau ít phút.');
        if (providerError.status === 400 || providerError.status === 401 || providerError.status === 403) throw new ServiceUnavailableException('Gemini từ chối yêu cầu. Hãy kiểm tra GEMINI_API_KEY và GEMINI_MODEL trong cấu hình backend.');
        throw new ServiceUnavailableException('Gemini hiện không khả dụng. Vui lòng thử lại sau.');
      }
    }
    if (!response) throw new ServiceUnavailableException('Gemini hiện không khả dụng. Vui lòng thử lại sau.');

    const stream = response.data as Readable;
    const decoder = new StringDecoder('utf8');
    let pending = '';
    let completed = false;
    let hasTextDelta = false;
    const processLine = (line: string): string | undefined => {
      if (!line.startsWith('data:')) return undefined;
      const payload = line.slice(5).trim();
      if (!payload) return undefined;
      if (payload === '[DONE]') {
        completed = true;
        return undefined;
      }
      let event: any;
      try { event = JSON.parse(payload); } catch { return undefined; }
      const type = event.event_type || event.type;
      if (type === 'step.delta' && event.delta?.type === 'text' && typeof event.delta.text === 'string') {
        hasTextDelta = true;
        return event.delta.text;
      }
      if (type === 'error' || type === 'interaction.failed') {
        this.logger.error(`Gemini stream returned ${type}${event.error?.message ? `: ${String(event.error.message).slice(0, 300)}` : ''}`);
        throw new ServiceUnavailableException('Gemini không thể hoàn tất câu trả lời. Vui lòng thử lại.');
      }
      if (type === 'interaction.completed') {
        const status = event.interaction?.status;
        if (status && status !== 'completed') {
          this.logger.error(`Gemini interaction ended with status ${status}`);
          throw new ServiceUnavailableException('Gemini không thể hoàn tất câu trả lời. Vui lòng thử lại.');
        }
        completed = true;
        if (!hasTextDelta && Array.isArray(event.interaction?.outputs)) {
          return event.interaction.outputs
            .filter((output: any) => output?.type === 'text' && typeof output.text === 'string')
            .map((output: any) => output.text)
            .join('\n');
        }
      }
      return undefined;
    };
    const iterator = stream[Symbol.asyncIterator]();
    try {
      while (true) {
        let timeout: ReturnType<typeof setTimeout> | undefined;
        let next: IteratorResult<unknown>;
        try {
          next = await Promise.race([
            iterator.next(),
            new Promise<never>((_, reject) => {
              timeout = setTimeout(() => reject(new Error('Gemini stream idle timeout')), this.streamIdleTimeoutMs);
            }),
          ]);
        } finally {
          if (timeout) clearTimeout(timeout);
        }
        if (next.done) break;
        const chunk = next.value;
        pending += Buffer.isBuffer(chunk)
          ? decoder.write(chunk)
          : chunk instanceof Uint8Array
            ? decoder.write(Buffer.from(chunk))
            : String(chunk);
        const lines = pending.split('\n');
        pending = lines.pop() || '';
        for (const line of lines) {
          const delta = processLine(line);
          if (delta) yield delta;
          if (completed) {
            stream.destroy();
            return;
          }
        }
      }
    } catch (error) {
      stream.destroy();
      if (error instanceof Error && error.message === 'Gemini stream idle timeout') {
        this.logger.warn(`Gemini stream produced no data for ${this.streamIdleTimeoutMs}ms.`);
        throw new ServiceUnavailableException('Gemini phản hồi quá lâu. Bạn thử gửi lại sau nhé.');
      }
      throw error;
    }
    pending += decoder.end();
    if (pending.trim()) {
      const delta = processLine(pending);
      if (delta) yield delta;
      if (completed) stream.destroy();
    }
  }

  private assertConfigured() {
    if (!this.apiKey || !this.chatModel || !this.embeddingModel) {
      throw new ServiceUnavailableException('AI chưa được cấu hình. Hãy kiểm tra GEMINI_API_KEY, GEMINI_MODEL và GEMINI_EMBEDDING_MODEL trong backend .env.');
    }
  }
}
