import { analyzeTravelQuery, normalizeSearchText, reciprocalRankFusion, rewriteFollowUpQuery } from './rag-query.util';

describe('RAG query understanding', () => {
  it('normalizes Vietnamese words without changing the original query', () => {
    expect(normalizeSearchText('Đà Lạt — nghỉ dưỡng')).toBe('da lat nghi duong');
  });

  it('extracts an approximate budget in millions of VND', () => {
    const plan = analyzeTravelQuery('Tìm tour Đà Lạt khoảng 3 triệu');
    expect(plan.intent).toBe('price');
    expect(plan.budgetMax).toBe(3_000_000);
    expect(plan.terms).toContain('lat');
  });

  it.each(['Tour 3 ngày 2 đêm', 'Tour 3n2d'])('extracts duration from %s', (query) => {
    expect(analyzeTravelQuery(query).durationDays).toBe(3);
  });

  it('adds recent user context for a referential follow-up', () => {
    const result = rewriteFollowUpQuery('Giá bao nhiêu?', [
      { role: 'user', content: 'Tìm tour Đà Lạt cho gia đình' },
      { role: 'assistant', content: 'Mình tìm thấy tour phù hợp.' },
    ]);
    expect(result).toContain('tour Đà Lạt');
    expect(result).toContain('Giá bao nhiêu?');
  });

  it('leaves a new standalone topic unchanged', () => {
    expect(rewriteFollowUpQuery('Kinh nghiệm đi Phú Quốc', [
      { role: 'user', content: 'Tìm tour Đà Lạt' },
    ])).toBe('Kinh nghiệm đi Phú Quốc');
  });

  it('combines semantic, keyword, and structured ranks', () => {
    const semantic = [{ id: 'blog', value: 'blog' }, { id: 'tour', value: 'tour' }];
    const keyword = [{ id: 'blog', value: 'blog' }];
    const structured = [{ id: 'tour', value: 'tour' }];
    expect(reciprocalRankFusion(semantic, keyword, structured, 2)[0]).toBe('tour');
  });
});
