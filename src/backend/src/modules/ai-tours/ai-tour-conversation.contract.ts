import { BadRequestException } from '@nestjs/common';
import {
  dateAt,
  dateValue,
  intValue,
  localToday,
  normalizeRequest,
  object,
  paces,
  services,
  textValue,
  transportation,
  travelerGroups,
} from './ai-tour.contract';
import type { Limits, TourRequest } from './ai-tour.contract';

export type TripDraft = Partial<Omit<TourRequest, 'totalBudget' | 'locale'>>;

const enumFields = {
  group: travelerGroups,
  transport: transportation,
  pace: paces,
  budgetBasis: ['PER_PERSON', 'TOTAL_GROUP'],
  currency: ['VND'],
  flightType: ['ONE_WAY', 'ROUND_TRIP'],
} as const;
const strings = {
  departure: 100,
  departureAirport: 3,
  arrivalAirport: 3,
  localTransport: 100,
  lodgingType: 100,
  hotelClass: 100,
  hotelArea: 100,
  dietary: 250,
  mobility: 250,
  notes: 400,
} as const;
const integers = {
  adults: [1, 30],
  children: [0, 30],
  rooms: [1, 30],
  guestsPerRoom: [1, 30],
  budgetAmount: [1, 1_000_000_000],
  durationDays: [1, 30],
} as const;
const booleans = ['suggestDestination', 'flexibleBudget', 'lodging'] as const;
const lists = [
  'childAges',
  'destinationIds',
  'includedCosts',
  'preferences',
  'amenities',
  'requiredPlaces',
  'excludedPlaces',
] as const;

export const draftFields = [
  ...Object.keys(enumFields),
  ...Object.keys(strings),
  ...Object.keys(integers),
  ...booleans,
  ...lists,
  'startDate',
  'endDate',
];

export function mergeDraft(
  previous: TripDraft,
  input: unknown,
  strict = true,
): TripDraft {
  const patch = object(input, 'Thông tin chuyến đi');
  const next: Record<string, unknown> = { ...previous };
  const accepted = new Set<string>();
  for (const [key, value] of Object.entries(patch)) {
    try {
      if (!draftFields.includes(key))
        throw new BadRequestException('Trường không hợp lệ.');
      if (value === null) {
        delete next[key];
      } else if (key in enumFields) {
        if (!(enumFields[key] as readonly unknown[]).includes(value))
          throw new BadRequestException('Lựa chọn không hợp lệ.');
        next[key] = value;
      } else if (key in strings) {
        next[key] = textValue(value, key, strings[key]);
      } else if (key in integers) {
        const [min, max] = integers[key as keyof typeof integers];
        next[key] = intValue(value, key, min, max);
      } else if (booleans.some((field) => key === field)) {
        if (typeof value !== 'boolean')
          throw new BadRequestException('Yêu cầu Có hoặc Không.');
        next[key] = value;
      } else if (key === 'startDate' || key === 'endDate') {
        next[key] = dateValue(value);
      } else {
        if (!Array.isArray(value) || value.length > 12)
          throw new BadRequestException('Danh sách không hợp lệ.');
        if (key === 'childAges')
          next[key] = value.map((item) => intValue(item, 'Tuổi', 0, 17));
        else if (key === 'destinationIds')
          next[key] = [
            ...new Set(
              value.map((item) => intValue(item, 'Điểm đến', 1, 2147483647)),
            ),
          ];
        else if (key === 'includedCosts') {
          if (!value.every((item) => services.includes(item)))
            throw new BadRequestException('Khoản chi không hợp lệ.');
          next[key] = [...new Set(value)];
        } else next[key] = value.map((item) => textValue(item, key, 100, true));
      }
      accepted.add(key);
    } catch (error) {
      if (strict) throw error;
    }
  }
  if (accepted.has('startDate') || accepted.has('durationDays')) {
    if (!accepted.has('endDate')) delete next.endDate;
  }
  if (accepted.has('endDate') && next.endDate !== previous.endDate) {
    if (!accepted.has('durationDays')) delete next.durationDays;
  }
  if (
    accepted.has('children') &&
    next.children !== previous.children &&
    !accepted.has('childAges')
  )
    delete next.childAges;
  if (
    accepted.has('budgetAmount') &&
    next.budgetAmount !== previous.budgetAmount &&
    !accepted.has('budgetBasis')
  )
    delete next.budgetBasis;
  if (
    accepted.has('departure') &&
    next.departure !== previous.departure &&
    !accepted.has('departureAirport')
  )
    delete next.departureAirport;
  if (accepted.has('destinationIds') && !accepted.has('arrivalAirport'))
    delete next.arrivalAirport;
  if (
    accepted.has('destinationIds') &&
    (next.destinationIds as number[] | undefined)?.length
  )
    next.suggestDestination = false;
  if (next.suggestDestination === true) delete next.destinationIds;
  return next as TripDraft;
}

export const questions = {
  departure: 'Bạn khởi hành từ tỉnh hoặc thành phố nào?',
  destinations: 'Bạn muốn đi đâu, hay để mình gợi ý điểm đến?',
  startDate: 'Bạn muốn đi ngày nào? Cho mình ngày, tháng và năm nhé.',
  endDate: 'Bạn muốn về ngày nào hoặc đi trong bao nhiêu ngày?',
  travelers: 'Nhóm mình có bao nhiêu người lớn và trẻ em?',
  childAges: 'Bạn cho mình tuổi của từng bé để tra đúng giá dịch vụ nhé.',
  budgetAmount: 'Bạn dự tính chi bao nhiêu cho chuyến đi?',
  budgetBasis: 'Mức ngân sách đó tính cho mỗi người hay cả nhóm?',
  transport: 'Bạn muốn đi bằng phương tiện nào?',
  lodging: 'Bạn có cần mình tìm chỗ lưu trú không?',
  rooms: 'Bạn muốn mấy phòng và tối đa bao nhiêu khách mỗi phòng?',
} as const;

export function inspectDraft(draft: TripDraft, limits: Limits) {
  const missing: (keyof typeof questions)[] = [];
  const endDate =
    draft.endDate ||
    (draft.startDate && draft.durationDays
      ? dateAt(draft.startDate, draft.durationDays - 1)
      : undefined);
  const days =
    draft.startDate && endDate
      ? (Date.parse(endDate) - Date.parse(draft.startDate)) / 86400000 + 1
      : 0;
  if (!draft.departure) missing.push('departure');
  if (!draft.suggestDestination && !draft.destinationIds?.length)
    missing.push('destinations');
  if (!draft.startDate) missing.push('startDate');
  if (!endDate) missing.push('endDate');
  if (!draft.adults || draft.children === undefined) missing.push('travelers');
  if (!draft.budgetAmount) missing.push('budgetAmount');
  if (!draft.budgetBasis) missing.push('budgetBasis');
  if (!draft.transport) missing.push('transport');
  if (days > 1 && draft.lodging === undefined) missing.push('lodging');
  const lodging = days > 1 && draft.lodging === true;
  if (lodging && (!draft.rooms || !draft.guestsPerRoom)) missing.push('rooms');
  if (
    draft.children &&
    (lodging || draft.transport === 'AIR' || draft.transport === 'AUTO') &&
    draft.childAges?.length !== draft.children
  )
    missing.push('childAges');
  if (missing.length) return { missing };

  try {
    if (draft.durationDays && draft.durationDays !== days)
      throw new BadRequestException(
        'Số ngày chưa khớp với ngày đi và ngày về.',
      );
    const request = normalizeRequest(
      {
        currency: 'VND',
        group: draft.adults === 1 && draft.children === 0 ? 'SOLO' : 'GROUP',
        pace: 'BALANCED',
        flexibleBudget: false,
        includedCosts: [
          ...(draft.transport === 'AIR' || draft.transport === 'AUTO'
            ? ['flight']
            : []),
          ...(lodging ? ['hotel'] : []),
          'transport',
          'activity',
          'food',
        ],
        ...draft,
        endDate,
        lodging,
        destinationIds: draft.destinationIds ?? [],
        suggestDestination: draft.suggestDestination ?? false,
      },
      limits,
      localToday(),
    );
    return { missing, request };
  } catch (error) {
    return {
      missing,
      issue:
        error instanceof BadRequestException
          ? error.message
          : 'Thông tin chuyến đi chưa hợp lệ.',
    };
  }
}
