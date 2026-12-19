import { BadRequestException } from '@nestjs/common';
import { normalizeRequest } from './ai-tour.contract';
import type {
  Candidate,
  DestinationRef,
  TourPlan,
  TourRequest,
} from './ai-tour.contract';
import { isStalePrice, validatePlan } from './ai-tour-plan';
import type { QualityReport } from './ai-tour-progress';

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

export function checkQuality(
  input: unknown,
  request: TourRequest,
  destinations: DestinationRef[],
  candidates: Candidate[],
  options: { userEdit?: boolean; demo?: boolean; at?: number } = {},
): { plan?: TourPlan; report: QualityReport } {
  try {
    const normalized = normalizeRequest(
      request,
      { maxDays: 14, maxGuests: 30, maxDestinations: 5 },
      request.startDate,
    );
    if (
      normalized.durationDays !== request.durationDays ||
      normalized.totalBudget !== request.totalBudget
    )
      throw new BadRequestException(
        'Ngày đi hoặc ngân sách không khớp dữ liệu đã khai.',
      );
    const plan = validatePlan(
      input,
      request,
      destinations,
      candidates,
      options,
    );
    const errors: string[] = [];
    const budgetExceeded = plan.budget.remaining < 0;
    if (budgetExceeded) errors.push('Các khoản có giá vượt ngân sách.');
    const scheduled = plan.itinerary.flatMap((day) => day.activities);
    const omitted = request.requiredPlaces.filter(
      (place) =>
        !scheduled.some(
          (item) => item.source && fold(item.source.name).includes(fold(place)),
        ),
    );
    if (omitted.length)
      errors.push('Chưa xếp được điểm bắt buộc: ' + omitted.join(', ') + '.');
    const missingData = [...plan.budget.missing];
    return {
      plan,
      report: {
        passed: errors.length === 0,
        errors,
        warnings: plan.warnings,
        repairable:
          budgetExceeded &&
          plan.selectedServices.some((selected) =>
            candidates.some(
              (choice) =>
                choice.task === selected.task &&
                choice.ref !== selected.ref &&
                choice.cost?.currency === request.currency &&
                choice.cost.basis === selected.cost?.basis &&
                choice.cost.unit < selected.cost.unit &&
                !isStalePrice(choice, options.at ?? Date.now()),
            ),
          ),
        missingData,
        validationSummary: errors.length
          ? 'Lịch trình còn điều kiện cần xem lại.'
          : 'Lịch trình đã qua kiểm tra dữ liệu.',
      },
    };
  } catch (error) {
    return {
      report: {
        passed: false,
        errors: [
          error instanceof BadRequestException
            ? error.message
            : 'Dữ liệu lịch trình chưa hợp lệ.',
        ],
        warnings: [],
        repairable: false,
        missingData: [],
        validationSummary: 'Lịch trình không qua kiểm tra cấu trúc.',
      },
    };
  }
}
