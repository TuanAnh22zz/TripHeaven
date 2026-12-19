import { lastValueFrom, toArray } from 'rxjs';
import type { AiProvider } from '../ai/ai-provider.interface';
import type { KnowledgeService, RetrievedKnowledgeChunk } from '../knowledge/knowledge.service';
import { ChatService } from './chat.service';

const guestToken = 'e'.repeat(64);
const tourChunk = {
  chunk_id: 11, document_id: 1, content: 'Đây là một tour biển có trong danh mục TripHeaven.',
  metadata: { document_type: 'tour', title: 'Phú Quốc cuối tuần', tour_id: 7 }, similarity: 0.9,
} as RetrievedKnowledgeChunk;

function setup() {
  const rows: Array<{ message_id: number; role: string; content: string; model?: string }> = [];
  const conversation = { title: 'Cuộc trò chuyện mới', update: jest.fn() };
  const conversationModel = { findOne: jest.fn().mockResolvedValue(conversation) };
  const messageModel = {
    create: jest.fn(async (row) => {
      const saved = { ...row, message_id: rows.length + 1 };
      rows.push(saved);
      return saved;
    }),
    findAll: jest.fn(async () => [...rows].reverse()),
  };
  const tourModel = {
    findAll: jest.fn().mockResolvedValue([{
      toJSON: () => ({
        tour_id: 7, name: 'Phú Quốc cuối tuần', slug: 'phu-quoc-cuoi-tuan', duration_days: 3,
        destinations: [{ name: 'Phú Quốc' }], description: 'Nghỉ dưỡng ở Phú Quốc trong ba ngày.',
        price_options: [{ option_name: 'Người lớn', price: 2_000_000 }, { option_name: 'Trẻ em', price: 500_000 }],
        discount: { is_active: true, discount_percent: 10 },
      }),
    }]),
  };
  const knowledge = {
    findDestinationMentions: jest.fn(async (messages: string[]) => messages.map((message) =>
      ['Phú Quốc', 'Nha Trang', 'Hà Nội'].filter((place) => message.includes(place)))),
    search: jest.fn().mockResolvedValue([]),
  };
  const streamAnswer = jest.fn<ReturnType<AiProvider['streamAnswer']>, Parameters<AiProvider['streamAnswer']>>(async function* () {
    yield 'Bạn có thể xem tour Phú Quốc cuối tuần để đi nghỉ biển trong 3 ngày. [S1]';
  });
  const ai = { modelName: 'test-gemini', embedMany: jest.fn(), streamAnswer } as AiProvider;
  const service = new ChatService(conversationModel as never, messageModel as never, tourModel as never, knowledge as unknown as KnowledgeService, ai);
  return {
    rows, knowledge, streamAnswer,
    send: async (text: string) => {
      const events = await lastValueFrom(service.streamMessage(42, text, undefined, guestToken).pipe(toArray()));
      const complete = events.find((event) => event.type === 'complete')?.data;
      expect(events.map((event) => event.type)).not.toContain('chat_error');
      expect(complete).toBeDefined();
      expect(rows.at(-1)?.content).toBe(complete.answer);
      return { complete, deltas: events.filter((event) => event.type === 'delta').map((event) => event.data.content).join(''), events };
    },
  };
}

describe('ChatService reply orchestration', () => {
  it('stores clarification metadata, searches once after departure, and keeps the no-results turn brief', async () => {
    const { send, knowledge, rows, streamAnswer } = setup();
    await send('Tết này mình muốn đi biển.');
    await send('Gia đình mình có 6 người.');
    const basis = await send('2 triệu.');
    expect(basis.deltas).toBe('2 triệu là ngân sách mỗi người hay cho cả gia đình 6 người?');
    expect(rows.at(-1)?.model).toBe('tripheaven:clarify:budget_basis');
    const departure = await send('Mỗi người.');
    expect(departure.deltas).toBe('Vậy ngân sách cho cả gia đình 6 người là khoảng 12 triệu. Bạn dự định khởi hành từ đâu để mình gợi ý thuận đường?');
    expect(knowledge.search).not.toHaveBeenCalled();

    const { complete } = await send('Hà Nội');
    expect(knowledge.search).toHaveBeenCalledTimes(1);
    expect(knowledge.search).toHaveBeenCalledWith(expect.stringMatching(/Hà Nội.*biển/s), 6, { budgetMax: 2_000_000, durationDays: null, destination: null });
    expect(complete).toMatchObject({ answer: 'Mình chưa tìm thấy tour phù hợp trong tầm giá này. Bạn muốn xem thêm ở mức ngân sách khác không?', tours: [], quick_replies: ['Điều chỉnh ngân sách'] });
    expect(streamAnswer).not.toHaveBeenCalled();
  });

  it('answers a tour price before resuming discovery even when an earlier budget is known', async () => {
    const { send, knowledge, streamAnswer } = setup();
    await send('Tìm tour Nha Trang 1 triệu/người.');
    knowledge.search.mockResolvedValue([tourChunk]);
    streamAnswer.mockImplementationOnce(async function* () { yield 'Giá người lớn của tour Phú Quốc cuối tuần hiện là 1.800.000 đồng. [S1]'; });
    const price = await send('Tour Phú Quốc giá bao nhiêu?');
    expect(knowledge.search).toHaveBeenLastCalledWith('Tour Phú Quốc giá bao nhiêu?', 6, { budgetMax: null, durationDays: null, destination: undefined });
    expect(streamAnswer.mock.calls[0][0]).toContain('Người lớn: 1.800.000 VND');
    expect(streamAnswer.mock.calls[0][0]).not.toContain('1.620.000');
    expect(price.complete.answer).toContain('1.800.000 đồng');
    expect(price.complete.tours[0]).toMatchObject({ name: 'Phú Quốc cuối tuần', price_options: [{ label: 'Người lớn', price: 1_800_000 }, { label: 'Trẻ em', price: 450_000 }] });
  });

  it('does not recommend a tour on the strength of child prices alone', async () => {
    const { send, knowledge, streamAnswer } = setup();
    knowledge.search.mockResolvedValue([tourChunk]);
    const reply = await send('Gợi ý tour Phú Quốc 1 triệu/người.');
    expect(reply.complete).toMatchObject({ tours: [], sources: [], quick_replies: ['Điều chỉnh ngân sách'] });
    expect(streamAnswer).not.toHaveBeenCalled();
  });

  it('asks which tour the customer means when there is no previous tour to refer to', async () => {
    const { send, knowledge, streamAnswer } = setup();
    const reply = await send('Tour này có còn chỗ không?');
    expect(reply.complete.answer).toContain('Bạn gửi tên hoặc đường dẫn tour');
    expect(knowledge.search).not.toHaveBeenCalled();
    expect(streamAnswer).not.toHaveBeenCalled();
  });

  it('removes leaked state even across provider chunks and streams the safe answer once', async () => {
    const { send, knowledge, streamAnswer } = setup();
    knowledge.search.mockResolvedValue([tourChunk]);
    const safe = 'Tour Phú Quốc cuối tuần có lịch trình 3 ngày. [S1]';
    streamAnswer.mockImplementationOnce(async function* () {
      yield 'Mình đã ghi';
      yield ' nhận ngày đi: Tết này; ngân sách: 2 triệu (chưa xác định).\n';
      yield '\n' + safe + '\n\nbudget_basis: unspecified\n\n' + safe;
    });
    const reply = await send('Gợi ý tour Phú Quốc 2 triệu/người.');
    expect(reply.deltas).toBe(safe);
    expect(reply.complete.answer).toBe(safe);
    expect(streamAnswer.mock.calls[0][0]).toContain('"budgetBasis":"per_person"');
  });

  it('retains verified tour cards and a natural reply when AI generation fails', async () => {
    const { send, knowledge, streamAnswer } = setup();
    knowledge.search.mockResolvedValue([tourChunk]);
    streamAnswer.mockImplementationOnce(async function* () { throw new Error('provider down'); });
    const reply = await send('Gợi ý tour ngay.');
    expect(reply.complete.answer).toContain('Bạn có thể mở các tour bên dưới');
    expect(reply.complete.tours).toHaveLength(1);
    expect(reply.deltas).toBe(reply.complete.answer);
  });

  it('distinguishes a failed lookup from a completed search with no matches', async () => {
    const { send, knowledge, streamAnswer } = setup();
    knowledge.search.mockRejectedValueOnce(new Error('catalog unavailable'));
    const reply = await send('Gợi ý tour ngay.');
    expect(reply.complete.answer).toBe('Mình chưa tra được thông tin tour lúc này. Bạn thử gửi lại yêu cầu sau ít phút nhé.');
    expect(reply.complete.tours).toEqual([]);
    expect(streamAnswer).not.toHaveBeenCalled();
  });
});
