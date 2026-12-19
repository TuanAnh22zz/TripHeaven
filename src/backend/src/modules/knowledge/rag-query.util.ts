export type ChatHistoryTurn = { role: 'user' | 'assistant'; content: string };

export interface TravelQueryPlan {
  originalQuery: string;
  normalizedQuery: string;
  terms: string[];
  intent: 'tour_search' | 'price' | 'duration' | 'destination' | 'general';
  budgetMax?: number;
  durationDays?: number;
}

const stopWords = new Set([
  'cho', 'toi', 'minh', 'ban', 'co', 'la', 'va', 'voi', 've', 'gi', 'nao', 'nhung', 'cac',
  'mot', 'nay', 'do', 'ay', 'kia', 'the', 'thi', 'sao', 'bao', 'nhieu', 'khong',
  'duoc', 'muon', 'can', 'tim', 'goi', 'y', 'phu', 'hop', 'khoang', 'tam', 'gia', 'duoi',
]);

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (letter) => letter === 'Đ' ? 'D' : 'd')
    .toLocaleLowerCase('vi-VN')
    .replace(/[^\p{L}\p{N}.,]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function rewriteFollowUpQuery(question: string, history: ChatHistoryTurn[]): string {
  const normalized = normalizeSearchText(question);
  const compactDuration = /\b\d+\s*n\s*\d+\s*d\b/.test(normalized);
  const standaloneDuration = /\b\d+\s*ngay(?:\s*\d+\s*dem)?\b/.test(normalized);
  const referential = /\b(tour nay|cho tour nay|gia bao nhieu|gia the nao|lich trinh (do|nay)|co bao gom|bao gom nhung gi|noi tren|cai do|thoi gian do)\b/.test(normalized);
  if (!compactDuration && !standaloneDuration && !referential) return question.trim();

  const previousUserTurns = history.filter((turn) => turn.role === 'user').slice(-2);
  if (!previousUserTurns.length) return question.trim();
  const context = previousUserTurns.map((turn) => turn.content.trim()).filter(Boolean).join('\n');
  return `${context}\n${question.trim()}`.slice(-1800);
}

export function analyzeTravelQuery(query: string): TravelQueryPlan {
  const normalizedQuery = normalizeSearchText(query);
  const millionMatch = normalizedQuery.match(/(?:\b(\d+(?:[.,]\d+)?)\s*(?:trieu|tr|m)\b)/);
  const groupedMoneyMatch = normalizedQuery.match(/\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:vnd|dong|d)?\b/);
  let budgetMax: number | undefined;
  if (millionMatch) {
    budgetMax = Math.round(Number(millionMatch[1].replace(',', '.')) * 1_000_000);
  } else if (groupedMoneyMatch) {
    budgetMax = Number(groupedMoneyMatch[1].replace(/[.,]/g, ''));
  }

  const durationMatch = normalizedQuery.match(/\b(\d+)\s*ngay(?:\s*\d+\s*dem)?\b/)
    || normalizedQuery.match(/\b(\d+)\s*n\s*\d+\s*d\b/);
  const durationDays = durationMatch ? Number(durationMatch[1]) : undefined;
  const terms = [...new Set(normalizedQuery
    .split(/\s+/)
    .filter((term) => term.length > 1 && !stopWords.has(term)))].slice(0, 12);

  let intent: TravelQueryPlan['intent'] = 'general';
  if (budgetMax !== undefined || /\b(gia|chi phi|ngan sach|trieu|vnd|dong)\b/.test(normalizedQuery)) intent = 'price';
  else if (durationDays !== undefined || /\b(ngay|dem|lich trinh|thoi luong)\b/.test(normalizedQuery)) intent = 'duration';
  else if (/\b(diem den|dia diem|o dau|thanh pho|khu du lich)\b/.test(normalizedQuery)) intent = 'destination';
  else if (/\b(tour|tim|goi y|nghi duong|gia dinh)\b/.test(normalizedQuery)) intent = 'tour_search';

  return { originalQuery: query, normalizedQuery, terms, intent, budgetMax, durationDays };
}

export interface RankedCandidate<T> {
  id: string;
  value: T;
}

export function reciprocalRankFusion<T>(
  semantic: RankedCandidate<T>[],
  keyword: RankedCandidate<T>[],
  structured: RankedCandidate<T>[],
  limit: number,
  rankConstant = 60,
): T[] {
  const scores = new Map<string, { value: T; score: number }>();
  const addRanks = (items: RankedCandidate<T>[], sourceWeight: number) => {
    items.forEach(({ id, value }, index) => {
      const existing = scores.get(id) || { value, score: 0 };
      existing.value = value;
      existing.score += sourceWeight / (rankConstant + index + 1);
      scores.set(id, existing);
    });
  };

  addRanks(semantic, 1);
  addRanks(keyword, 0.8);
  addRanks(structured, 1.4);
  return [...scores.values()].sort((a, b) => b.score - a.score).slice(0, limit).map((item) => item.value);
}
