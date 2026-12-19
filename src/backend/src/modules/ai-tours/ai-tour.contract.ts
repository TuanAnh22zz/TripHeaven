import { BadRequestException } from '@nestjs/common';

export const services = [
  'flight',
  'hotel',
  'food',
  'transport',
  'activity',
  'reserve',
] as const;
export const tasks = [
  'supervisor',
  'discovery',
  'flight',
  'hotel',
  'destination',
  'food',
  'transport',
  'activity',
  'planner',
  'quality',
  'optimizer',
  'validation',
] as const;
export type ServiceCategory = (typeof services)[number];
export type Task = (typeof tasks)[number];
export type TaskStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'COMPLETED'
  | 'UNAVAILABLE'
  | 'FAILED'
  | 'SKIPPED';
export type JobStatus =
  | 'QUEUED'
  | 'RUNNING'
  | 'COMPLETED'
  | 'PARTIALLY_COMPLETED'
  | 'CANCELLED'
  | 'FAILED'
  | 'TIMED_OUT';
export const activeStatuses: JobStatus[] = ['QUEUED', 'RUNNING'];
export const terminalStatuses: JobStatus[] = [
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'CANCELLED',
  'FAILED',
  'TIMED_OUT',
];
export const travelerGroups = [
  'FAMILY',
  'FRIENDS',
  'COUPLE',
  'SOLO',
  'GROUP',
] as const;
export const transportation = ['AIR', 'TRAIN', 'BUS', 'CAR', 'AUTO'] as const;
export const paces = ['RELAXED', 'BALANCED', 'EXPLORATION'] as const;
export const costBases = [
  'PER_PERSON',
  'PER_ROOM',
  'PER_NIGHT',
  'PER_GROUP',
  'PER_SERVICE',
] as const;

export interface Limits {
  maxDays: number;
  maxGuests: number;
  maxDestinations: number;
}

export interface TourRequest {
  departure: string;
  departureAirport: string;
  arrivalAirport: string;
  destinationIds: number[];
  suggestDestination: boolean;
  startDate: string;
  endDate: string;
  durationDays: number;
  adults: number;
  children: number;
  childAges: number[];
  group: (typeof travelerGroups)[number];
  transport: (typeof transportation)[number];
  flightType?: 'ONE_WAY' | 'ROUND_TRIP';
  localTransport: string;
  budgetAmount: number;
  budgetBasis: 'PER_PERSON' | 'TOTAL_GROUP';
  totalBudget: number;
  currency: 'VND';
  includedCosts: ServiceCategory[];
  flexibleBudget: boolean;
  lodging: boolean;
  lodgingType: string;
  hotelClass: string;
  rooms: number;
  guestsPerRoom: number;
  hotelArea: string;
  amenities: string[];
  preferences: string[];
  pace: (typeof paces)[number];
  requiredPlaces: string[];
  excludedPlaces: string[];
  dietary: string;
  mobility: string;
  notes: string;
  locale: 'vi-VN';
}

export interface DestinationRef {
  id: number;
  name: string;
  image: string | null;
}

export interface FlightSegment {
  number: string;
  from: string;
  to: string;
  departure: string;
  arrival: string;
}

export interface Candidate {
  ref: string;
  task: 'flight' | 'hotel' | 'destination' | 'food' | 'transport' | 'activity';
  name: string;
  detail: string;
  source: 'TripHeaven' | 'Google Routes' | 'SerpApi' | 'Demo';
  retrievedAt: string;
  providerId?: string;
  flight?: {
    type: 'ONE_WAY' | 'ROUND_TRIP';
    segments: FlightSegment[];
    returnSegments?: FlightSegment[];
  };
  stay?: {
    nights: number;
    rooms: number;
    checkIn: string;
    checkOut: string;
    nightly?: number;
  };
  offerId?: string;
  dataStatus?: 'LIVE_QUOTE' | 'ESTIMATED' | 'UNAVAILABLE' | 'DEMO';
  destinationId?: number;
  address?: string;
  area?: string;
  openingHours?: Record<string, string>;
  url?: string;
  coordinates?: { lat: number; lng: number };
  expiresAt?: string;
  refreshAfter?: string;
  start?: string;
  end?: string;
  cost?: {
    unit: number;
    basis: (typeof costBases)[number];
    status: 'LIVE_QUOTE' | 'ESTIMATED' | 'DEMO';
    currency: 'VND';
    fees?: 'INCLUDED' | 'UNKNOWN';
  };
}

export interface PlanActivity {
  title: string;
  description: string;
  start: string;
  end: string;
  ref: string | null;
}

export interface PlanDay {
  date: string;
  activities: PlanActivity[];
}

export interface Draft {
  title: string;
  summary: string;
  days: PlanDay[];
  selectedRefs: string[];
}

export interface CostItem {
  category: ServiceCategory;
  ref: string;
  name: string;
  basis: (typeof costBases)[number];
  unit: number;
  quantity: number;
  total: number;
  currency: 'VND';
  status: 'LIVE_QUOTE' | 'ESTIMATED' | 'DEMO';
  included: boolean;
}

export interface TourPlan extends Draft {
  schemaVersion: 1;
  itinerary: Array<{
    date: string;
    areas?: string[];
    activities: Array<
      PlanActivity & { id: string; durationMinutes: number; source?: Candidate }
    >;
  }>;
  destinations: DestinationRef[];
  sources: Candidate[];
  costItems: CostItem[];
  selectedServices: Candidate[];
  routeChecks?: Array<{
    date: string;
    from: string;
    to: string;
    distanceKm: number;
    travelMinutes: number;
    gapMinutes: number;
  }>;
  routeWarnings?: string[];
  budget: {
    total: number;
    knownTotal: number;
    pricedCount: number;
    remaining: number;
    missing: ServiceCategory[];
    excluded: ServiceCategory[];
    currency: 'VND';
  };
  warnings: string[];
  generatedAt: string;
  demo: boolean;
}

export const revisableServices = [
  'flight',
  'hotel',
  'transport',
  'optimizer',
] as const;
export type RevisableService = (typeof revisableServices)[number];

export type Revision = {
  tourId: string;
  version: number;
  instruction: string;
} & (
  | { day: number; service?: never }
  | { service: RevisableService; day?: never }
);

export function object(
  value: unknown,
  label = 'Dữ liệu',
): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException(label + ' không hợp lệ.');
  return value as Record<string, unknown>;
}

export function textValue(
  value: unknown,
  label: string,
  max: number,
  required = false,
): string {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string')
    throw new BadRequestException(label + ' không hợp lệ.');
  const result = value.trim();
  if ((required && !result) || result.length > max)
    throw new BadRequestException(label + ' không hợp lệ.');
  return result;
}

export function intValue(
  value: unknown,
  label: string,
  min: number,
  max: number,
): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new BadRequestException(
      label + ' phải từ ' + min + ' đến ' + max + '.',
    );
  }
  return value;
}

function flag(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean')
    throw new BadRequestException(label + ' không hợp lệ.');
  return value;
}

function choice<T extends string>(
  value: unknown,
  values: readonly T[],
  label: string,
): T {
  if (typeof value !== 'string' || !values.includes(value as T))
    throw new BadRequestException(label + ' không hợp lệ.');
  return value as T;
}

function array<T>(
  value: unknown,
  max: number,
  label: string,
  parse: (item: unknown) => T,
): T[] {
  if (!Array.isArray(value) || value.length > max)
    throw new BadRequestException(label + ' không hợp lệ.');
  return value.map(parse);
}

function labels(value: unknown, label: string, max = 12) {
  return [
    ...new Set(
      array(value ?? [], max, label, (item) =>
        textValue(item, label, 100, true),
      ),
    ),
  ];
}

export function localToday(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

export function dateValue(value: unknown): string {
  const input = textValue(value, 'Ngày', 10, true);
  const date = new Date(input + 'T00:00:00.000Z');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== input
  ) {
    throw new BadRequestException(
      'Ngày phải theo định dạng YYYY-MM-DD và có trên lịch.',
    );
  }
  return input;
}

export function dateAt(start: string, offset: number) {
  const date = new Date(start + 'T00:00:00.000Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function normalizeRequest(
  input: unknown,
  limits: Limits,
  today = localToday(),
): TourRequest {
  const body = object(input, 'Yêu cầu chuyến đi');
  const startDate = dateValue(body.startDate);
  const endDate = dateValue(body.endDate);
  const durationDays =
    (Date.parse(endDate) - Date.parse(startDate)) / 86_400_000 + 1;
  if (startDate < today || durationDays < 1 || durationDays > limits.maxDays) {
    throw new BadRequestException(
      'Chọn chuyến đi từ hôm nay, dài tối đa ' + limits.maxDays + ' ngày.',
    );
  }
  const adults = intValue(body.adults, 'Số người lớn', 1, limits.maxGuests);
  const children = intValue(
    body.children,
    'Số trẻ em',
    0,
    limits.maxGuests - adults,
  );
  const childAges = array(
    body.childAges ?? [],
    children,
    'Độ tuổi trẻ em',
    (item) => intValue(item, 'Tuổi', 0, 17),
  );
  if (childAges.length && childAges.length !== children)
    throw new BadRequestException('Điền tuổi cho tất cả trẻ em.');
  const group = choice(body.group, travelerGroups, 'Loại nhóm');
  if (
    (group === 'SOLO' && adults + children !== 1) ||
    (group === 'COUPLE' && adults + children !== 2)
  ) {
    throw new BadRequestException(
      'Số người chưa phù hợp với loại nhóm đã chọn.',
    );
  }
  const destinationIds = [
    ...new Set(
      array(body.destinationIds, limits.maxDestinations, 'Điểm đến', (item) =>
        intValue(item, 'Mã điểm đến', 1, 2_147_483_647),
      ),
    ),
  ];
  const suggestDestination = flag(body.suggestDestination, 'Gợi ý điểm đến');
  if (suggestDestination === Boolean(destinationIds.length))
    throw new BadRequestException('Chọn điểm đến hoặc để hệ thống gợi ý.');
  const transport = choice(body.transport, transportation, 'Phương tiện chính');
  const airport = (value: unknown) => {
    const code = textValue(value, 'Mã sân bay', 3).toUpperCase();
    if (code && !/^[A-Z]{3}$/.test(code))
      throw new BadRequestException('Mã sân bay phải có 3 chữ cái.');
    return code;
  };
  const departureAirport =
    transport === 'AIR' || transport === 'AUTO'
      ? airport(body.departureAirport)
      : '';
  const arrivalAirport =
    transport === 'AIR' || transport === 'AUTO'
      ? airport(body.arrivalAirport)
      : '';
  if (departureAirport && departureAirport === arrivalAirport)
    throw new BadRequestException('Sân bay đi và đến cần khác nhau.');
  const budgetAmount = intValue(
    body.budgetAmount,
    'Ngân sách',
    1,
    1_000_000_000,
  );
  const budgetBasis = choice(
    body.budgetBasis,
    ['PER_PERSON', 'TOTAL_GROUP'],
    'Cách tính ngân sách',
  );
  const includedCosts = [
    ...new Set(
      array(
        body.includedCosts,
        services.length,
        'Khoản tính vào ngân sách',
        (item) => choice(item, services, 'Khoản chi'),
      ),
    ),
  ];
  const lodging = durationDays > 1 && flag(body.lodging, 'Nhu cầu lưu trú');
  const rooms = lodging
    ? intValue(body.rooms, 'Số phòng', 1, adults + children)
    : 0;
  const guestsPerRoom = lodging
    ? intValue(body.guestsPerRoom, 'Số khách mỗi phòng', 1, limits.maxGuests)
    : 0;
  if (lodging && rooms * guestsPerRoom < adults + children)
    throw new BadRequestException('Số phòng chưa đủ cho nhóm khách.');
  const requiredPlaces = labels(body.requiredPlaces, 'Điểm muốn đến', 8);
  const excludedPlaces = labels(body.excludedPlaces, 'Điểm muốn tránh', 8);
  const normalize = (item: string) => item.toLocaleLowerCase('vi-VN');
  if (
    requiredPlaces.some((place) =>
      excludedPlaces.map(normalize).includes(normalize(place)),
    )
  ) {
    throw new BadRequestException(
      'Một địa điểm đang được chọn trong cả hai danh sách bắt buộc và muốn tránh.',
    );
  }
  return {
    departure: textValue(body.departure, 'Điểm khởi hành', 100, true),
    departureAirport,
    arrivalAirport,
    destinationIds,
    suggestDestination,
    startDate,
    endDate,
    durationDays,
    adults,
    children,
    childAges,
    group,
    transport,
    ...(body.flightType === undefined
      ? {}
      : {
          flightType: choice(
            body.flightType,
            ['ONE_WAY', 'ROUND_TRIP'] as const,
            'Loại vé máy bay',
          ),
        }),
    localTransport: textValue(
      body.localTransport,
      'Di chuyển tại điểm đến',
      100,
    ),
    budgetAmount,
    budgetBasis,
    totalBudget:
      budgetBasis === 'PER_PERSON'
        ? budgetAmount * (adults + children)
        : budgetAmount,
    currency: choice(body.currency, ['VND'], 'Tiền tệ'),
    includedCosts,
    flexibleBudget: flag(body.flexibleBudget, 'Linh hoạt ngân sách'),
    lodging,
    rooms,
    guestsPerRoom,
    lodgingType: lodging
      ? textValue(body.lodgingType, 'Loại lưu trú', 100)
      : '',
    hotelClass: lodging ? textValue(body.hotelClass, 'Hạng lưu trú', 100) : '',
    hotelArea: lodging ? textValue(body.hotelArea, 'Khu vực lưu trú', 100) : '',
    amenities: lodging ? labels(body.amenities, 'Tiện nghi') : [],
    pace: choice(body.pace, paces, 'Nhịp độ'),
    preferences: labels(body.preferences, 'Sở thích'),
    requiredPlaces,
    excludedPlaces,
    dietary: textValue(body.dietary, 'Yêu cầu ăn uống', 250),
    mobility: textValue(body.mobility, 'Yêu cầu di chuyển', 250),
    notes: textValue(body.notes, 'Yêu cầu riêng', 400),
    locale: 'vi-VN',
  };
}
