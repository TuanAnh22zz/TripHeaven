import { fitEmbeddingVectors } from './gemini-provider.service';
import { GeminiProviderService } from './gemini-provider.service';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'stream';

describe('fitEmbeddingVectors', () => {
  it('truncates Gemini default vectors and normalizes the configured prefix', () => {
    const [vector] = fitEmbeddingVectors([Array(3072).fill(1)], 1536);
    const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));

    expect(vector).toHaveLength(1536);
    expect(norm).toBeCloseTo(1, 10);
  });

  it('preserves vectors already matching the pgvector dimension', () => {
    const original = Array(1536).fill(0.25);
    const [vector] = fitEmbeddingVectors([original], 1536);

    expect(vector).toBe(original);
  });
});

describe('GeminiProviderService streaming requests', () => {
  const createProvider = (idleTimeout = '30000') => new GeminiProviderService(new ConfigService({
    GEMINI_API_KEY: 'test-key',
    GEMINI_MODEL: 'gemini-3.5-flash-lite',
    GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
    GEMINI_EMBEDDING_DIMENSIONS: '1536',
    AI_STREAM_IDLE_TIMEOUT_MS: idleTimeout,
  }));

  it('retries a transient provider 503 once and streams the answer', async () => {
    const provider = createProvider();
    const post = jest.fn()
      .mockRejectedValueOnce(Object.assign(new Error('service unavailable'), {
        isAxiosError: true,
        response: { status: 503, data: { error: { message: 'temporarily overloaded' } } },
      }))
      .mockResolvedValueOnce({ data: Readable.from([
        'data: {"event_type":"step.delta","delta":{"type":"text","text":"Xin chào"}}\n\n',
        'data: {"event_type":"interaction.completed","interaction":{"status":"completed"}}\n\n',
      ]) });
    (provider as any).http.post = post;

    const output: string[] = [];
    for await (const delta of provider.streamAnswer('system', [], 'hello')) output.push(delta);

    expect(post).toHaveBeenCalledTimes(2);
    expect(output.join('')).toBe('Xin chào');
  });

  it('does not retry a non-transient model or key error', async () => {
    const provider = createProvider();
    const post = jest.fn().mockRejectedValue(Object.assign(new Error('bad request'), {
      isAxiosError: true,
      response: { status: 400, data: { error: { message: 'invalid model' } } },
    }));
    (provider as any).http.post = post;

    await expect(async () => {
      for await (const _delta of provider.streamAnswer('system', [], 'hello')) { /* consume stream */ }
    }).rejects.toThrow('GEMINI_API_KEY và GEMINI_MODEL');
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('ends the stream when Gemini sends interaction.completed without closing its connection', async () => {
    const provider = createProvider();
    const completion = 'data: {"event_type":"interaction.completed","interaction":{"status":"completed","outputs":[{"type":"text","text":"Kết quả hoàn tất"}]}}\n\n';
    let sent = false;
    const openStream = new Readable({
      read() {
        if (!sent) {
          sent = true;
          this.push(completion);
        }
      },
    });
    (provider as any).http.post = jest.fn().mockResolvedValue({ data: openStream });

    const output: string[] = [];
    for await (const delta of provider.streamAnswer('system', [], 'hello')) output.push(delta);

    expect(output.join('')).toBe('Kết quả hoàn tất');
    expect(openStream.destroyed).toBe(true);
  });

  it('fails a stalled stream instead of waiting forever', async () => {
    const provider = createProvider('20');
    const stalledStream = new Readable({ read() { /* deliberately wait */ } });
    (provider as any).http.post = jest.fn().mockResolvedValue({ data: stalledStream });

    await expect(async () => {
      for await (const _delta of provider.streamAnswer('system', [], 'hello')) { /* consume stream */ }
    }).rejects.toThrow('Gemini phản hồi quá lâu');
    expect(stalledStream.destroyed).toBe(true);
  });

  it('preserves Vietnamese text when a UTF-8 character is split between network chunks', async () => {
    const provider = createProvider();
    const event = Buffer.from('data: {"event_type":"step.delta","delta":{"type":"text","text":"Đà Lạt"}}\n\n', 'utf8');
    const splitAt = event.indexOf(Buffer.from('Đ', 'utf8')) + 1;
    (provider as any).http.post = jest.fn().mockResolvedValue({
      data: Readable.from([event.slice(0, splitAt), event.slice(splitAt)]),
    });

    const output: string[] = [];
    for await (const delta of provider.streamAnswer('system', [], 'hello')) output.push(delta);

    expect(output.join('')).toBe('Đà Lạt');
  });
});
