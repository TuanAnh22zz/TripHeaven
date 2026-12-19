import { BadRequestException } from '@nestjs/common';
import {
  dateAt,
  dateValue,
  object,
  services,
  textValue,
} from './ai-tour.contract';
import type {
  Candidate,
  CostItem,
  DestinationRef,
  Draft,
  PlanActivity,
  ServiceCategory,
  TourPlan,
  TourRequest,
} from './ai-tour.contract';

const freeTime = [
  'Thời gian tự do',
  'Nghỉ ngơi',
  'Ăn uống tự túc',
  'Di chuyển theo kế hoạch',
  'Nhận phòng',
  'Trả phòng',
] as const;
const pricedTasks = new Set<string>([
  'flight',
  'hotel',
  'transport',
  'food',
  'activity',
]);
const weekday = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  timeZone: 'UTC',
});

export function isStalePrice(source: Candidate, at: number) {
  return [source.expiresAt, source.refreshAfter].some(
    (time) =>
      time && (!Number.isFinite(Date.parse(time)) || Date.parse(time) <= at),
  );
}

function normalized(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

function minutes(time: string): number {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))
    throw new BadRequestException('Giờ hoạt động phải theo định dạng HH:mm.');
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function validActivity(
  input: unknown,
  candidates: Map<string, Candidate>,
  request: TourRequest,
  allowUserActivity: boolean,
): PlanActivity {
  const activity = object(input, 'Hoạt động');
  const start = textValue(activity.start, 'Giờ bắt đầu', 5, true);
  const end = textValue(activity.end, 'Giờ kết thúc', 5, true);
  if (minutes(start) >= minutes(end))
    throw new BadRequestException('Giờ kết thúc phải sau giờ bắt đầu.');
  const ref =
    activity.ref === null
      ? null
      : textValue(activity.ref, 'Nguồn hoạt động', 200, true);
  const source = ref ? candidates.get(ref) : undefined;
  if (
    ref &&
    (!source || !['destination', 'food', 'activity'].includes(source.task))
  )
    throw new BadRequestException('Hoạt động tham chiếu nguồn không hợp lệ.');
  const title =
    source?.name || textValue(activity.title, 'Tên hoạt động', 120, true);
  if (!source && !allowUserActivity && !freeTime.some((item) => item === title))
    throw new BadRequestException('Hoạt động do AI đề xuất cần có nguồn.');
  if (
    request.excludedPlaces.some((item) =>
      normalized(title).includes(normalized(item)),
    )
  )
    throw new BadRequestException('Lịch trình chứa địa điểm cần tránh.');
  return {
    title,
    start,
    end,
    ref,
    description: allowUserActivity
      ? textValue(activity.description, 'Mô tả', 400)
      : source?.detail || '',
  };
}

export function calculateBudget(
  request: TourRequest,
  sources: Candidate[],
  at: number,
) {
  const items: CostItem[] = [];
  for (const source of sources) {
    const price = source.cost;
    if (
      !price ||
      price.currency !== request.currency ||
      !pricedTasks.has(source.task) ||
      isStalePrice(source, at)
    )
      continue;
    const quantity = {
      PER_PERSON: request.adults + request.children,
      PER_ROOM: request.rooms,
      PER_NIGHT: Math.max(0, request.durationDays - 1),
      PER_GROUP: 1,
      PER_SERVICE: 1,
    }[price.basis];
    const total = price.unit * quantity;
    if (!Number.isSafeInteger(total) || total < 0) continue;
    const category = source.task as ServiceCategory;
    items.push({
      category,
      ref: source.ref,
      name: source.name,
      basis: price.basis,
      unit: price.unit,
      quantity,
      total,
      status: price.status,
      currency: price.currency,
      included: request.includedCosts.includes(category),
    });
  }
  const includedItems = items.filter((item) => item.included);
  const knownTotal = includedItems.reduce((sum, item) => sum + item.total, 0);
  const missing = request.includedCosts.filter(
    (category) =>
      !items.some((item) => item.category === category) &&
      !(category === 'hotel' && !request.lodging) &&
      !(category === 'flight' && !['AIR', 'AUTO'].includes(request.transport)),
  );
  return {
    items,
    budget: {
      total: request.totalBudget,
      knownTotal,
      pricedCount: includedItems.length,
      remaining: request.totalBudget - knownTotal,
      missing,
      excluded: services.filter(
        (category) => !request.includedCosts.includes(category),
      ),
      currency: request.currency,
    },
  };
}

export function validatePlan(
  input: unknown,
  request: TourRequest,
  destinations: DestinationRef[],
  sources: Candidate[],
  options: { userEdit?: boolean; demo?: boolean; at?: number } = {},
): TourPlan {
  const plan = object(input, 'Lịch trình');
  const at = options.at ?? Date.now();
  const available = new Map(sources.map((item) => [item.ref, item]));
  const title = textValue(plan.title, 'Tên tour', 120, true);
  const summary = textValue(plan.summary, 'Giới thiệu tour', 500);
  if (!Array.isArray(plan.days) || plan.days.length !== request.durationDays)
    throw new BadRequestException('Lịch trình cần đủ số ngày của chuyến đi.');
  const days = plan.days.map((raw, index) => {
    const day = object(raw, 'Ngày');
    const date = dateValue(day.date);
    if (date !== dateAt(request.startDate, index))
      throw new BadRequestException('Ngày hoạt động nằm ngoài chuyến đi.');
    if (!Array.isArray(day.activities) || day.activities.length > 12)
      throw new BadRequestException('Mỗi ngày được có tối đa 12 hoạt động.');
    const activities = day.activities
      .map((item) =>
        validActivity(item, available, request, Boolean(options.userEdit)),
      )
      .sort((a, b) => minutes(a.start) - minutes(b.start));
    const used = new Set<string>();
    activities.forEach((item, i) => {
      const key = item.ref || normalized(item.title) + ':' + item.start;
      if (
        used.has(key) ||
        (i > 0 && minutes(activities[i - 1].end) > minutes(item.start))
      ) {
        throw new BadRequestException(
          'Có hoạt động bị trùng hoặc chồng giờ trong ngày ' +
            (index + 1) +
            '.',
        );
      }
      used.add(key);
      const source = item.ref ? available.get(item.ref) : undefined;
      const hours =
        source?.openingHours?.[weekday.format(new Date(date)).toLowerCase()];
      if (hours && /^(closed|đóng cửa)$/i.test(hours.trim())) {
        throw new BadRequestException(
          item.title + ' được nguồn ghi là đóng cửa vào ngày ' + date + '.',
        );
      }
    });
    return { date, activities };
  });
  if (
    !Array.isArray(plan.selectedRefs) ||
    plan.selectedRefs.length > 8 ||
    plan.selectedRefs.some((ref) => typeof ref !== 'string')
  ) {
    throw new BadRequestException('Danh sách dịch vụ đã chọn không hợp lệ.');
  }
  const selectedRefs = [...new Set<string>(plan.selectedRefs)];
  const selectedServices = selectedRefs.map((ref) => {
    const source = available.get(ref);
    if (!source || !['flight', 'hotel', 'transport'].includes(source.task))
      throw new BadRequestException('Dịch vụ không thuộc kết quả tìm kiếm.');
    if (
      (source.task === 'hotel' && !request.lodging) ||
      (source.task === 'flight' && !['AIR', 'AUTO'].includes(request.transport))
    ) {
      throw new BadRequestException(
        'Dịch vụ không phù hợp với yêu cầu chuyến đi.',
      );
    }
    return source;
  });
  if (
    new Set(selectedServices.map((item) => item.task)).size !==
    selectedServices.length
  ) {
    throw new BadRequestException(
      'Chọn tối đa một phương án cho mỗi nhóm dịch vụ.',
    );
  }
  const selectedFlight = selectedServices.find(
    (item) => item.task === 'flight',
  );
  const flightTime = /^(\d{4}-\d{2}-\d{2})[ T]((?:[01]\d|2[0-3]):[0-5]\d)/;
  const arrival = selectedFlight?.end?.match(flightTime);
  if (
    arrival &&
    days.some((day) =>
      day.activities.some(
        (activity) =>
          activity.ref &&
          (day.date < arrival[1] ||
            (day.date === arrival[1] && activity.start < arrival[2])),
      ),
    )
  ) {
    throw new BadRequestException(
      'Lịch trình có hoạt động trước giờ chuyến bay đến.',
    );
  }
  const returns =
    selectedFlight?.flight?.returnSegments?.[0]?.departure.match(flightTime);
  if (
    returns &&
    days.some((day) =>
      day.activities.some(
        (activity) =>
          activity.ref &&
          (day.date > returns[1] ||
            (day.date === returns[1] &&
              minutes(activity.end) > minutes(returns[2]) - 120)),
      ),
    )
  ) {
    throw new BadRequestException(
      'Lịch tham quan chưa chừa đủ 120 phút dự phòng trước giờ bay về. Hãy kiểm tra thời gian tới sân bay.',
    );
  }
  const activities = days.flatMap((day) => day.activities);
  const activitySources = [
    ...new Set(activities.map((item) => item.ref).filter(Boolean)),
  ].map((ref) => available.get(ref!)!);
  const { items, budget } = calculateBudget(
    request,
    [...selectedServices, ...activitySources],
    at,
  );
  const warnings: string[] = [];
  if (budget.remaining < 0)
    warnings.push(
      'Chi phí đã có cao hơn ngân sách. Thử đổi phương tiện, chỗ ở hoặc chọn thêm hoạt động miễn phí.',
    );
  if (budget.missing.length)
    warnings.push(
      'Một số khoản chưa có giá. Tổng hiện tại chỉ cộng các khoản đã biết.',
    );
  if (selectedServices.some((item) => isStalePrice(item, at)))
    warnings.push(
      'Có giá tham khảo đã hết hạn, cần kiểm tra lại với nhà cung cấp.',
    );
  if (selectedServices.length || activitySources.length)
    warnings.push(
      'Hãy xác nhận giờ mở cửa, thời gian nối chuyến và điều kiện dịch vụ trước khi đi.',
    );
  const missingPlaces = request.requiredPlaces.filter(
    (name) =>
      !activities.some(
        (item) => item.ref && normalized(item.title).includes(normalized(name)),
      ),
  );
  if (missingPlaces.length)
    warnings.push(
      'Chưa xác minh được điểm bắt buộc: ' + missingPlaces.join(', ') + '.',
    );
  const itinerary = days.map((day) => {
    const entries = day.activities.map((item, index) => ({
      ...item,
      id: day.date + '-' + (index + 1),
      durationMinutes: minutes(item.end) - minutes(item.start),
      ...(item.ref ? { source: available.get(item.ref) } : {}),
    }));
    const areas = entries.flatMap(({ source }) => {
      const area =
        source?.area ||
        destinations.find((place) => place.id === source?.destinationId)?.name;
      return area ? [area] : [];
    });
    return { date: day.date, areas: [...new Set(areas)], activities: entries };
  });
  return {
    schemaVersion: 1,
    title,
    summary,
    days,
    selectedRefs,
    itinerary,
    destinations,
    sources,
    costItems: items,
    selectedServices,
    budget,
    warnings,
    generatedAt: new Date(at).toISOString(),
    demo: Boolean(options.demo),
  };
}

export function buildDraft(
  request: TourRequest,
  destinations: DestinationRef[],
  candidates: Candidate[],
): Draft {
  const found = candidates.filter(
    (item) =>
      ['destination', 'activity', 'food'].includes(item.task) &&
      !request.excludedPlaces.some((value) =>
        normalized(item.name).includes(normalized(value)),
      ),
  );
  const visit = [...found].sort((a, b) => {
    const priority = (item: Candidate) =>
      Number(
        request.requiredPlaces.some((place) =>
          normalized(item.name).includes(normalized(place)),
        ),
      );
    return priority(b) - priority(a);
  });
  const location = destinations.map((item) => item.name).join(' · ');
  return {
    title: location
      ? ('Chuyến đi ' + location).slice(0, 120)
      : 'Chuyến đi của bạn',
    summary:
      'Lịch trình đề xuất gồm các thời điểm tham quan, ăn uống và nghỉ ngơi. Các hoạt động chưa có nguồn được để ở chế độ tự túc.',
    selectedRefs: [],
    days: Array.from({ length: request.durationDays }, (_, index) => {
      const date = dateAt(request.startDate, index);
      const candidate = visit[index];
      const hours =
        candidate?.openingHours?.[weekday.format(new Date(date)).toLowerCase()];
      const place =
        hours && /^(closed|đóng cửa)$/i.test(hours.trim())
          ? undefined
          : candidate;
      return {
        date,
        activities: [
          {
            title: place?.name || freeTime[0],
            description: place?.detail || '',
            start: '09:00',
            end: '11:00',
            ref: place?.ref || null,
          },
          {
            title: freeTime[2],
            description: '',
            start: '12:00',
            end: '13:00',
            ref: null,
          },
        ],
      };
    }),
  };
}
