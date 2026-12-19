import { normalizeSearchText } from '../knowledge/rag-query.util';

export type BudgetBasis = 'per_person' | 'total' | 'unspecified';
export type BudgetScope = 'tour' | 'trip';
export type DiscoveryField = 'budget' | 'style' | 'companions' | 'travelers' | 'budget_basis' | 'departure' | 'destination' | 'duration';
export type RetrievalPurpose = 'recommendation' | 'tour_details' | 'travel_question';
export type TravelChatAction =
  | { type: 'clarify'; field: DiscoveryField }
  | { type: 'retrieve'; purpose: RetrievalPurpose }
  | { type: 'summary' }
  | { type: 'general' };

export interface TravelContext {
  destination: string | null;
  departureLocation: string | null;
  departureDate: string | null;
  returnDate: string | null;
  durationDays: number | null;
  durationNights: number | null;
  numberOfTravelers: number | null;
  budgetAmount: number | null;
  budgetBasis: BudgetBasis | null;
  budgetScope: BudgetScope | null;
  budgetFlexible: boolean | null;
  travelStyles: string[];
  companions: string | null;
  specialNeeds: string[];
}

const emptyTravelContext = (): TravelContext => ({
  destination: null,
  departureLocation: null,
  departureDate: null,
  returnDate: null,
  durationDays: null,
  durationNights: null,
  numberOfTravelers: null,
  budgetAmount: null,
  budgetBasis: null,
  budgetScope: null,
  budgetFlexible: null,
  travelStyles: [],
  companions: null,
  specialNeeds: [],
});

const styleTerms: Array<{ label: string; terms: string[] }> = [
  { label: 'biển', terms: ['bien', 'tam bien', 'dao'] },
  { label: 'núi rừng', terms: ['nui rung', 'leo nui', 'san may'] },
  { label: 'nghỉ dưỡng', terms: ['nghi duong', 'resort', 'thu gian'] },
  { label: 'khám phá', terms: ['kham pha', 'phieu luu', 'trekking'] },
  { label: 'sinh thái', terms: ['sinh thai', 'vuon quoc gia', 'thien nhien'] },
  { label: 'văn hóa, lịch sử', terms: ['van hoa', 'lich su', 'di tich'] },
  { label: 'tâm linh', terms: ['tam linh', 'hanh huong', 'chua'] },
  { label: 'trải nghiệm', terms: ['trai nghiem', 'am thuc', 'dia phuong'] },
];

function amountFromText(text: string): number | null {
  const million = text.match(/\b(\d+(?:[.,]\d+)?)\s*(?:trieu|tr|m)\b/);
  if (million) return Math.round(Number(million[1].replace(',', '.')) * 1_000_000);
  const thousand = text.match(/\b(\d+(?:[.,]\d+)?)\s*(?:nghin|ngan|k)\b/);
  if (thousand) return Math.round(Number(thousand[1].replace(',', '.')) * 1_000);
  const written = text.match(/\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:vnd|dong|d)?\b|\b(\d+)\s*(?:vnd|dong|d)\b/);
  if (written) return Number((written[1] || written[2]).replace(/[.,]/g, ''));
  return null;
}

function hasNegativeMention(text: string, terms: string[]) {
  return terms.some((term) => new RegExp(`\\b(?:khong|bo|tranh|thoi)\\s+(?:muon\\s+)?(?:di\\s+)?${term}\\b`).test(text));
}

export function extractTravelContext(
  userMessages: string[],
  destinationMentions: string[][] = [],
  pendingFields: Array<DiscoveryField | undefined> = [],
): TravelContext {
  const context = emptyTravelContext();

  userMessages.forEach((message, index) => {
    const text = normalizeSearchText(message);
    const mentions = destinationMentions[index] || [];
    const pending = pendingFields[index];
    if (informationalPurpose(message) || summaryRequest(text)) return;
    const bareDeparture = pending === 'departure' && /^[\p{L}][\p{L}\s.]{1,39}$/u.test(message.trim())
      && !/\b(doi|chuyen|den|muon|ngan sach|linh hoat|gia dinh|ban be|mot minh)\b/.test(text)
      && !isTravelPlanningIntent(message);

    if (/\b(di dau cung duoc|chua chon diem den|khong can co dinh diem den)\b/.test(text)) context.destination = null;
    else if (mentions.length && !bareDeparture) context.destination = mentions.at(-1)!;

    if (/\b(khong can ngan sach|khong gioi han ngan sach|ngan sach khong gioi han|bo qua ngan sach|ngan sach linh hoat|khong co muc ngan sach cu the|chua chot ngan sach)\b/.test(text)) {
      context.budgetAmount = null;
      context.budgetBasis = null;
      context.budgetScope = null;
      context.budgetFlexible = true;
    } else {
      const amount = amountFromText(text);
      const basis = /\b(moi (?:nguoi|khach)|mot nguoi|tren moi dau nguoi|per person|(?:trieu|tr|m|nghin|ngan|k|vnd|dong|d) (?:nguoi|khach))\b/.test(text)
        ? 'per_person'
        : /\b(tong(?: ca| chi phi| ngan sach)?|cho ca (?:nhom|gia dinh|\d+ nguoi)|tat ca)\b/.test(text)
          ? 'total'
          : null;
      const scope = /\b(chi (?:tinh|danh cho) tour|rieng (?:cho|phan) tour|gia tour|ngan sach (?:cho|danh cho) tour|tien tour|chi phi tour)\b/.test(text)
        ? 'tour'
        : /\b(ca chuyen(?: di)?|toan bo chuyen(?: di)?|tinh ca (?:ve|khach san|an o)|bao gom (?:ve|khach san|an o))\b/.test(text)
          ? 'trip'
          : null;
      if (amount !== null && Number.isSafeInteger(amount) && amount > 0) {
        const revisingBudget = /\b(tang|giam|nang|ha|doi|dieu chinh) (?:muc )?ngan sach\b/.test(text);
        context.budgetBasis = basis ?? (revisingBudget ? context.budgetBasis : null) ?? 'unspecified';
        context.budgetScope = scope ?? (revisingBudget ? context.budgetScope : null);
        context.budgetAmount = amount;
        context.budgetFlexible = null;
      } else if (context.budgetAmount !== null && (basis || scope)) {
        if (scope) context.budgetScope = scope;
        if (basis && (pending === 'budget_basis' || /^(moi nguoi|mot nguoi|tong(?: ca (?:chuyen|nhom|gia dinh)| cho nhom)?)[.]*$/.test(text) || /\b(ngan sach|muc nay|khoan nay)\b/.test(text))) {
          context.budgetBasis = basis;
        }
      }
      if (/\b(linh hoat|co the them|co the nhich)\b/.test(text)) context.budgetFlexible = true;
      else if (/\b(khong the vuot|toi da|khong co them|co dinh ngan sach)\b/.test(text)) context.budgetFlexible = false;
    }

    const days = text.match(/\b(\d+)\s*ngay(?:\s*(\d+)\s*dem)?\b/)
      || text.match(/\b(\d+)\s*n\s*(\d+)\s*d\b/);
    if (/\b(bo qua thoi luong|khong can gioi han thoi gian|chua chot thoi luong)\b/.test(text)) {
      context.durationDays = null;
      context.durationNights = null;
    } else if (days) {
      context.durationDays = Number(days[1]);
      context.durationNights = days[2] === undefined ? null : Number(days[2]);
    }

    const people = [...text.matchAll(/\b([1-9]\d?)\s*(?:nguoi|khach|thanh vien)\b/g)].at(-1);
    if (/\b(khong can tinh so khach|bo so khach|khong biet so khach)\b/.test(text)) context.numberOfTravelers = null;
    else if (people) context.numberOfTravelers = Number(people[1]);

    const dates = [...message.matchAll(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/g)]
      .filter((date) => Number(date[1]) >= 1 && Number(date[1]) <= 31 && Number(date[2]) >= 1 && Number(date[2]) <= 12);
    const month = text.match(/\b((?:dau|cuoi)\s+)?thang\s+(\d{1,2})\b/);
    const proposedDate = /\b(tet nay|dip tet nay|vao dip tet)\b/.test(text) ? 'Tết này' : month?.[0];
    if (proposedDate && proposedDate !== context.departureDate) {
      context.departureDate = proposedDate;
      context.returnDate = null;
    }
    if (/\b(chua chot ngay|bo ngay khoi hanh|khong quan trong ngay di)\b/.test(text)) {
      context.departureDate = null;
      context.returnDate = null;
    }
    if (/\b(chua biet ngay ve|bo ngay ve|khong can ngay ve)\b/.test(text)) context.returnDate = null;
    for (const [dateIndex, date] of dates.entries()) {
      const value = `${date[1].padStart(2, '0')}/${date[2].padStart(2, '0')}${date[3] ? `/${date[3]}` : ''}`;
      const beforeDate = normalizeSearchText(message.slice(Math.max(0, date.index! - 24), date.index));
      if (/\b(den|ket thuc|ve|ve vao)$/.test(beforeDate)) context.returnDate = value;
      else if (dateIndex === 0) {
        if (context.departureDate !== value && dates.length === 1) context.returnDate = null;
        context.departureDate = value;
      }
      else context.returnDate = value;
    }

    const departure = text.match(/\b(?:xuat phat(?: tu| o)?|khoi hanh(?: tu| o)?|di tu|tu)\s+([\p{L}\s]{2,40}?)(?=\s+(?:den|di|vao|ngay|trong)\b|[,.;!?]|$)/u);
    if (departure?.[1]?.trim()) context.departureLocation = departure[1].trim();
    else if (bareDeparture) context.departureLocation = mentions.at(-1) || message.trim();

    const isReplacement = /\b(thay vi|chuyen sang|doi sang|khong muon .* nua|thoi .* nua)\b/.test(text);
    const positiveStyles: string[] = [];
    for (const style of styleTerms) {
      const found = style.terms.some((term) => new RegExp(`\\b${term}\\b`).test(text));
      if (!found) continue;
      if (hasNegativeMention(text, style.terms)) context.travelStyles = context.travelStyles.filter((item) => item !== style.label);
      else positiveStyles.push(style.label);
    }
    if (isReplacement && positiveStyles.length) context.travelStyles = [];
    context.travelStyles = [...new Set([...context.travelStyles, ...positiveStyles])];

    if (/\b(di mot minh|mot minh|solo)\b/.test(text)) {
      context.companions = 'một mình';
      context.numberOfTravelers = 1;
    }
    else if (/\b(cung gia dinh|ca gia dinh|gia dinh)\b/.test(text)) context.companions = 'gia đình';
    else if (/\b(ban be|nhom ban)\b/.test(text)) context.companions = 'bạn bè';
    else if (/\b(vo chong|cap doi|nguoi yeu|hai dua)\b/.test(text)) context.companions = 'người thân/cặp đôi';

    const needs: Array<[string, RegExp]> = [
      ['có trẻ em', /\b(co tre em|tre nho|em be)\b/],
      ['có người lớn tuổi', /\b(nguoi cao tuoi|nguoi lon tuoi|nguoi gia)\b/],
      ['ăn chay', /\b(an chay|mon chay)\b/],
      ['hỗ trợ di chuyển', /\b(xe lan|kho di chuyen|han che di chuyen)\b/],
    ];
    for (const [label, pattern] of needs) {
      if (pattern.test(text)) context.specialNeeds = [...new Set([...context.specialNeeds, label])];
      if (new RegExp(`\\b(khong|khong can)\\s+${normalizeSearchText(label)}\\b`).test(text)) context.specialNeeds = context.specialNeeds.filter((item) => item !== label);
    }
  });

  return context;
}

function summaryRequest(text: string) {
  return /\b(tom tat|nhac lai|xac nhan lai|tong hop)\b/.test(text)
    && /\b(nhu cau|ke hoach|chuyen di|yeu cau|minh da noi)\b/.test(text);
}

function informationalPurpose(message: string): 'tour_details' | 'travel_question' | undefined {
  const text = normalizeSearchText(message);
  const statesBudget = /\b(ngan sach|du tru|chi tinh tour|chi danh cho tour|rieng cho tour|tien tour)\b/.test(text)
    && !/\b(bao nhieu|the nao|gom nhung gi|co bao gom)\b/.test(text);
  if (statesBudget && (amountFromText(text) !== null || /\b(chi tinh|bao gom|ca chuyen)\b/.test(text))) return undefined;
  if (/\b(so sanh|bao gom|gom nhung gi|lich trinh|gia bao nhieu|gia the nao|bao nhieu tien|gia cua|hoan tien|co con cho|khoi hanh ngay nao|tour nay|tour do|tour tren)\b/.test(text)
      && !recommendationRequest(text)) return 'tour_details';
  if (/\b(thoi tiet|nhiet do|co (?:lanh|mua)\b.*\bkhong|dep khong|mua nao|kinh nghiem|hanh ly|nen chuan bi gi|ve may bay|an gi|an o dau)\b/.test(text)) {
    return 'travel_question';
  }
  return undefined;
}

function recommendationRequest(text: string) {
  return /\b(tim (?:giup minh )?(?:tour|tua)|goi y(?: ngay)?(?: cho minh)? (?:tour|tua)|(?:co )?tour nao|chon tour|cho minh xem tour|xem tour phu hop|goi y ngay)\b/.test(text);
}

export function isTravelPlanningIntent(message: string): boolean {
  const text = normalizeSearchText(message);
  return recommendationRequest(text) || /\b(tet|du lich|di choi|muon di|muon len ke hoach|nen di dau|di dau choi|goi y diem den|len ke hoach|chuyen di tiep theo)\b/.test(text);
}

function isContextAnswer(message: string) {
  const text = normalizeSearchText(message);
  return amountFromText(text) !== null
    || /\b(linh hoat|moi nguoi|mot nguoi|tong|chi tinh tour|ca chuyen|gia dinh|ban be|mot minh|cap doi|bien|nui rung|nghi duong|kham pha|sinh thai|van hoa|lich su|tam linh|trai nghiem|xuat phat|khoi hanh|doi ngay|thang \d|(?:di )?tu \p{L}|\d+\s*(?:nguoi|khach|thanh vien|ngay|n\s*\d+\s*d))\b/u.test(text)
    || /\b\d{1,2}[/-]\d{1,2}\b/.test(message);
}

export function decideTravelChatAction(input: {
  message: string;
  priorUserMessages: string[];
  pendingField?: DiscoveryField;
  context: TravelContext;
  previousContext?: TravelContext;
  destinationMentioned: boolean;
}): TravelChatAction {
  const { message, priorUserMessages, pendingField, context, previousContext, destinationMentioned } = input;
  const text = normalizeSearchText(message);
  if (summaryRequest(text)) return { type: 'summary' };

  const information = informationalPurpose(message);
  if (information) return { type: 'retrieve', purpose: information };
  if (/^(doi diem den|dieu chinh ngan sach|doi thoi luong)[.]*$/.test(text)) {
    const field = text.startsWith('doi diem den') ? 'destination' : text.startsWith('doi thoi luong') ? 'duration' : 'budget';
    return { type: 'clarify', field };
  }

  const directRecommendation = recommendationRequest(text);
  const planning = isTravelPlanningIntent(message);
  const continuePlanning = (pendingField !== undefined || priorUserMessages.some(isTravelPlanningIntent))
    && (destinationMentioned || isContextAnswer(message) || (pendingField === 'departure' && context.departureLocation !== previousContext?.departureLocation));
  if (planning || continuePlanning) {
    if (context.budgetAmount !== null && context.budgetBasis === 'unspecified') return { type: 'clarify', field: 'budget_basis' };
    if (context.budgetBasis === 'total' && !context.numberOfTravelers && context.companions !== 'một mình') {
      return { type: 'clarify', field: 'travelers' };
    }
    if (directRecommendation || context.destination) return { type: 'retrieve', purpose: 'recommendation' };
    if (pendingField === 'budget_basis' && context.budgetBasis !== 'unspecified' && !context.departureLocation && context.departureDate) {
      return { type: 'clarify', field: 'departure' };
    }
    if (!context.budgetAmount && !context.budgetFlexible) {
      const prefersCompanionHint = context.travelStyles.length > 0 && !context.companions && !context.numberOfTravelers;
      return { type: 'clarify', field: prefersCompanionHint ? 'companions' : 'budget' };
    }
    if (!context.travelStyles.length && !context.departureLocation && !context.durationDays && !context.companions) {
      return { type: 'clarify', field: 'style' };
    }
    return { type: 'retrieve', purpose: 'recommendation' };
  }

  if (/\b(tour|diem den|chinh sach|dat phong|du lich|khach san)\b/.test(text) || destinationMentioned) {
    return { type: 'retrieve', purpose: 'travel_question' };
  }
  return { type: 'general' };
}

export function getPerPersonBudget(context: TravelContext): number | null {
  if (context.budgetAmount === null) return null;
  if (context.budgetBasis === 'per_person') return context.budgetAmount;
  if (context.budgetBasis !== 'total') return null;
  const travelers = context.numberOfTravelers || (context.companions === 'một mình' ? 1 : 0);
  return travelers > 0 ? Math.floor(context.budgetAmount / travelers) : null;
}
