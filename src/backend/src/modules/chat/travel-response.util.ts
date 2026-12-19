import { normalizeSearchText } from '../knowledge/rag-query.util';
import type { DiscoveryField, RetrievalPurpose, TravelContext } from './travel-context.util';

export interface LocalReply {
  message: string;
  quickReplies?: string[];
}

const money = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

function budgetText(amount: number) {
  if (amount >= 1_000_000 && amount % 10_000 === 0) return money.format(amount / 1_000_000) + ' triệu';
  return money.format(amount) + ' đồng';
}

function groupText(context: TravelContext) {
  if (context.companions === 'gia đình') return context.numberOfTravelers ? 'cả gia đình ' + context.numberOfTravelers + ' người' : 'cả gia đình';
  return context.numberOfTravelers && context.numberOfTravelers > 1 ? 'cả nhóm ' + context.numberOfTravelers + ' người' : 'cả chuyến đi';
}

const clarificationFields: readonly DiscoveryField[] = ['budget', 'style', 'companions', 'travelers', 'budget_basis', 'departure', 'destination', 'duration'];

export function clarificationModel(field: DiscoveryField) {
  return 'tripheaven:clarify:' + field;
}

export function readClarification(message: { model?: string | null; content: string }): DiscoveryField | undefined {
  const savedField = clarificationFields.find((field) => clarificationModel(field) === message.model);
  if (savedField || message.model) return savedField;

  // Older deterministic questions did not store a field. Match only their closing question.
  const text = normalizeSearchText(message.content);
  if (text.endsWith('muc ngan sach nay la cho moi nguoi hay tong chi phi cua ca chuyen di')) return 'budget_basis';
  if (text.endsWith('neu la tong cho ca nhom, ban cu noi ro giup minh nhe.')) return 'budget';
  if (text.endsWith('ban thich chuyen di thien ve bien, nghi duong hay kham pha nui rung hon')) return 'style';
  if (text.endsWith('ban du dinh di cung gia dinh, ban be hay di mot minh')) return 'companions';
  if (text.endsWith('co bao nhieu nguoi se tham gia chuyen di')) return 'travelers';
  return undefined;
}

export function discoveryReply(field: DiscoveryField, context: TravelContext): LocalReply {
  switch (field) {
    case 'budget':
      return {
        message: context.companions === 'gia đình'
          ? 'Gia đình mình dự trù khoảng bao nhiêu cho chuyến đi' + (context.departureDate === 'Tết này' ? ' dịp Tết' : '') + '?'
          : 'Bạn muốn dành khoảng bao nhiêu cho chuyến đi?',
        quickReplies: ['Khoảng 3 triệu/người', 'Khoảng 5 triệu/người', 'Ngân sách linh hoạt'],
      };
    case 'style':
      return { message: 'Bạn thích đi biển, nghỉ dưỡng hay khám phá núi rừng hơn?', quickReplies: ['Biển', 'Nghỉ dưỡng', 'Núi rừng'] };
    case 'companions':
      return { message: 'Bạn dự định đi cùng gia đình, bạn bè hay đi một mình?', quickReplies: ['Gia đình', 'Bạn bè', 'Một mình'] };
    case 'travelers':
      return {
        message: context.budgetBasis === 'total'
          ? 'Chuyến này có bao nhiêu người để mình tính tầm giá tour phù hợp cho cả nhóm?'
          : 'Chuyến này có bao nhiêu người đi cùng bạn?',
        quickReplies: ['2 khách', '4 khách', '6 khách'],
      };
    case 'budget_basis':
      return {
        message: (context.budgetAmount !== null ? budgetText(context.budgetAmount) : 'Mức này') + ' là ngân sách mỗi người hay cho ' + groupText(context) + '?',
        quickReplies: ['Mỗi người', 'Tổng cho nhóm'],
      };
    case 'departure': {
      const total = context.budgetBasis === 'per_person' && context.budgetAmount && context.numberOfTravelers
        ? context.budgetAmount * context.numberOfTravelers
        : null;
      return {
        message: (total ? 'Vậy ngân sách cho ' + groupText(context) + ' là khoảng ' + budgetText(total) + '. ' : '')
          + 'Bạn dự định khởi hành từ đâu để mình gợi ý thuận đường?',
      };
    }
    case 'destination':
      return { message: 'Bạn muốn đổi sang điểm đến nào? Nếu chưa chọn, bạn có thể nói kiểu chuyến đi mình thích.' };
    case 'duration':
      return { message: 'Bạn muốn dành mấy ngày cho chuyến đi?', quickReplies: ['2 ngày 1 đêm', '3 ngày 2 đêm', '4 ngày 3 đêm'] };
  }
}

export function confirmTravelNeeds(context: TravelContext): LocalReply {
  const party = context.companions === 'gia đình' ? 'Gia đình bạn' : context.companions === 'bạn bè' ? 'Nhóm bạn' : 'Bạn';
  const people = context.numberOfTravelers === 1 ? ' đi một mình' : context.numberOfTravelers ? ' đi cùng nhóm ' + context.numberOfTravelers + ' người' : '';
  const preferences = [
    context.destination || (context.travelStyles.includes('biển') ? 'biển' : ''),
    context.departureLocation ? 'từ ' + context.departureLocation : '',
    context.departureDate === 'Tết này' ? 'dịp Tết' : context.departureDate ? 'vào ' + context.departureDate : '',
    context.returnDate ? 'và về ngày ' + context.returnDate : '',
    context.durationDays ? 'trong ' + context.durationDays + ' ngày' + (context.durationNights ? ' ' + context.durationNights + ' đêm' : '') : '',
  ].filter(Boolean).join(' ');
  const trip = preferences
    ? party + (context.numberOfTravelers && context.numberOfTravelers > 1 ? ' có ' + context.numberOfTravelers + ' người, dự định đi ' : ' dự định đi ')
      + preferences + (context.numberOfTravelers === 1 ? ' một mình.' : '.')
    : people ? party + people + '.' : '';
  const preferencesNotMentioned = context.destination ? context.travelStyles : context.travelStyles.filter((style) => style !== 'biển');
  const extra = [
    preferencesNotMentioned.length ? 'ưu tiên ' + preferencesNotMentioned.join(', ') : '',
    context.specialNeeds.length ? 'lưu ý ' + context.specialNeeds.join(', ') : '',
  ].filter(Boolean).join(' và ');
  const amount = context.budgetAmount;
  const budget = amount !== null
    ? (context.budgetScope === 'tour' ? 'Ngân sách tour khoảng ' : context.budgetScope === 'trip' ? 'Ngân sách cho chuyến đi khoảng ' : 'Ngân sách khoảng ')
      + budgetText(amount) + (context.budgetBasis === 'per_person' ? ' mỗi người.' : context.budgetBasis === 'total' ? ' cho ' + groupText(context) + '.' : '.')
    : '';
  const missingBasis = amount !== null && context.budgetBasis === 'unspecified' ? discoveryReply('budget_basis', context).message : '';
  return { message: [trip, extra ? 'Mình sẽ ' + extra + '.' : '', missingBasis || budget].filter(Boolean).join(' ') || 'Bạn muốn đi đâu hoặc thích chuyến đi theo kiểu nào?' };
}

export function noTourReply(context: TravelContext, purpose: RetrievalPurpose, appliedBudget: boolean): LocalReply {
  if (purpose === 'tour_details') {
    return { message: 'Mình chưa tìm thấy thông tin đã xác minh cho tour bạn hỏi. Bạn gửi tên hoặc đường dẫn tour để mình tra lại được không?' };
  }
  if (appliedBudget) {
    return { message: 'Mình chưa tìm thấy tour phù hợp trong tầm giá này. Bạn muốn xem thêm ở mức ngân sách khác không?', quickReplies: ['Điều chỉnh ngân sách'] };
  }
  if (context.destination) {
    return { message: 'Mình chưa tìm thấy tour phù hợp ở ' + context.destination + '. Bạn có muốn thử một điểm đến khác không?', quickReplies: ['Đổi điểm đến'] };
  }
  return {
    message: 'Mình chưa tìm thấy tour phù hợp với lựa chọn hiện tại. Bạn muốn thử đổi điểm đến hoặc thời lượng không?',
    quickReplies: ['Đổi điểm đến', 'Đổi thời lượng'],
  };
}

export function unavailableReply(purpose: RetrievalPurpose | 'general', hasTourCards: boolean): LocalReply {
  if (hasTourCards) {
    return { message: 'Mình chưa thể tư vấn chi tiết lúc này. Bạn có thể mở các tour bên dưới để xem giá và thông tin hiện có.' };
  }
  if (purpose === 'recommendation' || purpose === 'tour_details') {
    return { message: 'Mình chưa tra được thông tin tour lúc này. Bạn thử gửi lại yêu cầu sau ít phút nhé.' };
  }
  return { message: 'Mình chưa trả lời được câu hỏi này lúc này. Bạn thử lại sau ít phút nhé.' };
}
