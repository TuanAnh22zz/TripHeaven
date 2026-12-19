import { buildTravelAssistantPrompt } from './travel-assistant.prompt';
import {
  decideTravelChatAction,
  extractTravelContext,
  getPerPersonBudget,
} from './travel-context.util';
import type { DiscoveryField } from './travel-context.util';
import { confirmTravelNeeds, discoveryReply, noTourReply, readClarification } from './travel-response.util';

function turn(messages: string[], mentions: string[][] = [], fields: Array<DiscoveryField | undefined> = []) {
  const context = extractTravelContext(messages, mentions, fields);
  const action = decideTravelChatAction({
    message: messages.at(-1)!,
    priorUserMessages: messages.slice(0, -1),
    previousContext: extractTravelContext(messages.slice(0, -1), mentions.slice(0, -1), fields.slice(0, -1)),
    context,
    pendingField: fields.at(-1),
    destinationMentioned: Boolean(mentions.at(-1)?.length),
  });
  return { context, action };
}

const recommend = { type: 'retrieve', purpose: 'recommendation' };

describe('TripHeaven travel conversation', () => {
  it('asks only the relevant question on each turn, then uses a short departure reply in context', () => {
    const messages = ['Tết này mình muốn đi biển.', 'Gia đình mình có 6 người.', '2 triệu.', 'Mỗi người.', 'Hà Nội'];
    const fields: Array<DiscoveryField | undefined> = [undefined, 'companions', 'budget', 'budget_basis', 'departure'];
    const mentions = [[], [], [], [], ['Hà Nội']];
    const expected: DiscoveryField[] = ['companions', 'budget', 'budget_basis', 'departure'];

    expected.forEach((field, index) => {
      const { context, action } = turn(messages.slice(0, index + 1), mentions.slice(0, index + 1), fields.slice(0, index + 1));
      expect(action).toEqual({ type: 'clarify', field });
      const { message } = discoveryReply(field, context);
      expect(message.match(/\?/g)).toHaveLength(1);
      expect(message).not.toMatch(/ghi nhận|;|ngày đi:|số khách:|chưa rõ/i);
      if (field === 'budget_basis') expect(message).toBe('2 triệu là ngân sách mỗi người hay cho cả gia đình 6 người?');
      if (field === 'departure') expect(message).toContain('cả gia đình 6 người là khoảng 12 triệu');
    });
    const { action, context } = turn(messages, mentions, fields);
    expect(action).toEqual(recommend);
    expect(context).toMatchObject({ departureLocation: 'Hà Nội', destination: null, companions: 'gia đình', departureDate: 'Tết này', numberOfTravelers: 6, travelStyles: ['biển'] });
    expect(getPerPersonBudget(context)).toBe(2_000_000);
  });

  it('uses all the details in one message without making the customer repeat them', () => {
    const { context, action } = turn(['Tìm tour Phú Quốc 3 ngày 2 đêm, 4 triệu/người chỉ tính tour, đi 2 người, thích biển và nghỉ dưỡng.'], [['Phú Quốc']]);
    expect(action).toEqual(recommend);
    expect(context).toMatchObject({ destination: 'Phú Quốc', durationDays: 3, durationNights: 2, budgetAmount: 4_000_000, budgetBasis: 'per_person', budgetScope: 'tour', numberOfTravelers: 2, travelStyles: ['biển', 'nghỉ dưỡng'] });
  });

  it('understands short replies written without accents', () => {
    const messages = ['Tet nay muon di bien', 'gia dinh', '6 nguoi', '2 trieu', 'moi nguoi'];
    const { context, action } = turn(messages, [], [undefined, 'companions', 'budget', 'budget', 'budget_basis']);
    expect(action).toEqual({ type: 'clarify', field: 'departure' });
    expect(context).toMatchObject({ companions: 'gia đình', numberOfTravelers: 6, departureDate: 'Tết này', budgetAmount: 2_000_000, budgetBasis: 'per_person' });
    expect(extractTravelContext(['Bạn bè']).companions).toBe('bạn bè');
  });

  it.each(['Khoảng 2 triệu', 'Dưới 2 triệu', 'Tối đa 2.000.000 VND'])('does not infer a per-person budget from %s', (budget) => {
    const { context, action } = turn(['Tìm tour Đà Nẵng', budget], [['Đà Nẵng'], []]);
    expect(action).toEqual({ type: 'clarify', field: 'budget_basis' });
    expect(context).toMatchObject({ budgetAmount: 2_000_000, budgetBasis: 'unspecified', budgetScope: null });
    expect(getPerPersonBudget(context)).toBeNull();
    const prompt = buildTravelAssistantPrompt('', context, 'tour_details');
    expect(prompt).not.toMatch(/"budgetBasis"|"budgetScope"|"travelers"|"[^\"]+":null|unspecified/);
  });

  it('keeps group basis and whole-trip scope distinct from a per-person tour price', () => {
    const messages = ['Tổng 12 triệu cho 6 người, ngân sách cho cả chuyến đi gồm vé máy bay'];
    const context = extractTravelContext(messages);
    expect(context).toMatchObject({ budgetBasis: 'total', budgetScope: 'trip', numberOfTravelers: 6 });
    expect(getPerPersonBudget(context)).toBe(2_000_000);
    const adjusted = extractTravelContext([...messages, 'Chỉ tính tour']);
    expect(adjusted).toMatchObject({ budgetBasis: 'total', budgetScope: 'tour', budgetAmount: 12_000_000 });
    expect(extractTravelContext([...messages, 'Ngân sách linh hoạt'])).toMatchObject({ budgetAmount: null, budgetBasis: null, budgetScope: null, budgetFlexible: true });
  });

  it('asks for headcount if the total is established and knows how to use the short group reply', () => {
    const messages = ['Gợi ý tour nghỉ dưỡng, khoảng 12 triệu', 'Tổng cho nhóm'];
    const { action, context } = turn(messages, [], [undefined, 'budget_basis']);
    expect(action).toEqual({ type: 'clarify', field: 'travelers' });
    expect(getPerPersonBudget(context)).toBeNull();
    expect(getPerPersonBudget(extractTravelContext([...messages, '6 người'], [], [undefined, 'budget_basis', 'travelers']))).toBe(2_000_000);
  });

  it('replaces party size, destination, dates and duration while keeping valid preferences', () => {
    const messages = [
      'Mình muốn đi Nha Trang từ 10/12 đến 13/12, 4 ngày 3 đêm, tổng 12 triệu cho 6 người, thích đi biển.',
      'Còn 4 người.',
      'Đổi sang Phú Quốc.',
      'Đổi sang ngày 15/12/2026, đi 3 ngày.',
    ];
    const { context, action } = turn(messages, [['Nha Trang'], [], ['Phú Quốc'], []]);
    expect(action).toEqual(recommend);
    expect(context).toMatchObject({ destination: 'Phú Quốc', departureDate: '15/12/2026', returnDate: null, durationDays: 3, durationNights: null, numberOfTravelers: 4, travelStyles: ['biển'] });
    expect(getPerPersonBudget(context)).toBe(3_000_000);
    expect(extractTravelContext([messages[0]], [['Nha Trang']])).toMatchObject({ departureDate: '10/12', returnDate: '13/12' });
  });

  it.each([
    ['Tour Đà Lạt giá bao nhiêu?', 'tour_details'],
    ['Tour này có bao gồm vé máy bay không?', 'tour_details'],
    ['Đà Lạt có lạnh vào tháng 12 không?', 'travel_question'],
    ['Thời tiết Đà Lạt thế nào?', 'travel_question'],
  ])('answers %s without resuming discovery or replacing an existing destination', (question, purpose) => {
    const { context, action } = turn(['Mình muốn đi Nha Trang vào dịp Tết, khoảng 2 triệu.', question], [['Nha Trang'], ['Đà Lạt']], [undefined, 'budget_basis']);
    expect(context).toMatchObject({ destination: 'Nha Trang', departureDate: 'Tết này', budgetBasis: 'unspecified' });
    expect(action).toEqual({ type: 'retrieve', purpose });
  });

  it('lets a direct request search immediately and does not continue discovery for a general question', () => {
    expect(turn(['Gợi ý tour ngay']).action).toEqual(recommend);
    expect(turn(['Tết này mình muốn đi biển', 'Thủ đô của Canada là gì?'], [], [undefined, 'companions']).action).toEqual({ type: 'general' });
  });

  it('summarizes only on request and asks for missing basis in plain language', () => {
    const { action, context } = turn(['Tết này mình muốn đi biển, gia đình có 6 người, khoảng 2 triệu.', 'Tóm tắt nhu cầu chuyến đi giúp mình.']);
    expect(action).toEqual({ type: 'summary' });
    const { message } = confirmTravelNeeds(context);
    expect(message).toContain('6 người, dự định đi biển dịp Tết');
    expect(message).toContain('2 triệu là ngân sách mỗi người hay cho cả gia đình 6 người?');
    expect(message).not.toMatch(/;|chưa xác định|null|unspecified/);
  });

  it('offers a concrete adjustment after a search with no suitable tours', () => {
    const { context } = turn(['Tour Phú Quốc 2 triệu/người'], [['Phú Quốc']]);
    expect(noTourReply(context, 'recommendation', true)).toMatchObject({ quickReplies: ['Điều chỉnh ngân sách'] });
    expect(noTourReply(context, 'recommendation', false)).toMatchObject({ quickReplies: ['Đổi điểm đến'] });
    expect(readClarification({ content: 'Mình đã ghi nhận ngân sách: 2 triệu. Mức ngân sách này là cho mỗi người hay tổng chi phí của cả chuyến đi?' })).toBe('budget_basis');
  });
});
