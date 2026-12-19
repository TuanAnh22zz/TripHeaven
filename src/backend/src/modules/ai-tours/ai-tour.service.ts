import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { createHmac, timingSafeEqual } from 'crypto';
import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import axios from 'axios';
import { AiTourJob, CustomTour } from '../../models/AiTourModel/ai-tour.model';
import { AiTourQuote } from '../../models/AiTourModel/ai-tour-quote.model';
import {
  Booking,
  BookingStatus,
} from '../../models/BookingModel/booking.model';
import { Destination } from '../../models/TourModel/destination.model';
import { AiTourAgents, redactContact } from './ai-tour-agents';
import {
  activeStatuses,
  intValue,
  localToday,
  normalizeRequest,
  object,
  revisableServices,
  tasks,
  terminalStatuses,
  textValue,
} from './ai-tour.contract';
import type {
  Candidate,
  DestinationRef,
  Draft,
  JobStatus,
  RevisableService,
  Revision,
  Task,
  TaskStatus,
  TourPlan,
  TourRequest,
} from './ai-tour.contract';
import { buildDraft, validatePlan } from './ai-tour-plan';
import { checkQuality } from './ai-tour-quality';
import {
  hasEventAlreadyArrived,
  measureWork,
  parseWorkflowEvent,
  stepResult,
  trackWork,
  workCounts,
  workflowSteps,
} from './ai-tour-progress';
import type {
  FailureCode,
  JobProgress,
  QualityReport,
  TaskReport,
  WorkflowStep,
} from './ai-tour-progress';
import { AiTourResearchService } from './ai-tour-research.service';
import type { ResearchTask } from './ai-tour-research.service';
import { AiTourRouteService } from './ai-tour-route.service';

const researchTasks: ResearchTask[] = [
  'flight',
  'hotel',
  'destination',
  'food',
  'transport',
  'activity',
];
const finalStatuses: TaskStatus[] = [
  'COMPLETED',
  'FAILED',
  'UNAVAILABLE',
  'SKIPPED',
];
const workflowError = 'Dịch vụ lập tour đang gián đoạn. Bạn có thể thử lại.';
const planError = 'Không thể xác minh lịch trình lần này. Bạn có thể thử lại.';
const setTasks = (status: TaskStatus) =>
  Object.fromEntries(tasks.map((task) => [task, status])) as Record<
    Task,
    TaskStatus
  >;
type StepOutcome = {
  status: TaskStatus;
  changes?: Record<string, unknown>;
  candidates?: Candidate[];
  code?: FailureCode;
  quality?: QualityReport;
  advice?: string[];
};
const draftOf = ({ title, summary, days, selectedRefs }: Draft): Draft => ({
  title,
  summary,
  days,
  selectedRefs,
});

export function jobCapability(
  secret: string,
  id: string,
  attempt: number,
  deadline: number,
): string {
  return createHmac('sha256', secret)
    .update([id, attempt, deadline].join('.'))
    .digest('hex');
}

export function capabilityMatches(a: string, b: string): boolean {
  return (
    /^[a-f0-9]{64}$/.test(a) &&
    /^[a-f0-9]{64}$/.test(b) &&
    timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
  );
}

@Injectable()
export class AiTourService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AiTourService.name);
  private readonly webhook: string;
  private readonly webhookSecret: string;
  private readonly callbackSecret: string;
  private readonly timeout: number;
  private readonly attempts: number;
  private readonly perUser: number;
  private readonly totalConcurrent: number;
  private readonly hourlyRequests: number;
  private readonly optimizeRounds: number;
  private readonly advisoryReview: boolean;
  private readonly demo: boolean;
  private timer?: ReturnType<typeof setInterval>;
  private pumping = false;
  readonly limits: {
    maxDays: number;
    maxGuests: number;
    maxDestinations: number;
  };

  constructor(
    @InjectModel(AiTourJob) private readonly jobs: typeof AiTourJob,
    @InjectModel(CustomTour) private readonly tours: typeof CustomTour,
    @InjectModel(Destination) private readonly destinations: typeof Destination,
    private readonly db: Sequelize,
    private readonly research: AiTourResearchService,
    private readonly agents: AiTourAgents,
    config: ConfigService,
    private readonly routeResearch?: AiTourRouteService,
  ) {
    const setting = (
      key: string,
      fallback: number,
      min: number,
      max: number,
    ) => {
      const raw = config.get<string>(key);
      return Math.min(
        max,
        Math.max(
          min,
          raw === undefined || raw === '' || !Number.isFinite(Number(raw))
            ? fallback
            : Math.trunc(Number(raw)),
        ),
      );
    };
    this.webhook = config.get<string>('N8N_TOUR_WEBHOOK_URL') || '';
    this.webhookSecret = config.get<string>('N8N_WEBHOOK_SECRET') || '';
    this.callbackSecret = config.get<string>('N8N_CALLBACK_SECRET') || '';
    this.timeout = setting('AI_TOUR_JOB_TIMEOUT_MS', 240_000, 30_000, 900_000);
    this.attempts = setting('AI_TOUR_MAX_ATTEMPTS', 3, 1, 5);
    this.perUser = setting('AI_TOUR_MAX_USER_JOBS', 1, 1, 3);
    this.totalConcurrent = setting('AI_TOUR_MAX_RUNNING_JOBS', 3, 1, 10);
    this.hourlyRequests = setting('AI_TOUR_MAX_HOURLY_REQUESTS', 8, 1, 30);
    this.optimizeRounds = setting('AI_TOUR_MAX_OPTIMIZATION_ROUNDS', 2, 0, 2);
    this.advisoryReview =
      config.get<string>('AI_TOUR_ADVISORY_REVIEW') === 'true';
    this.limits = {
      maxDays: setting('AI_TOUR_MAX_DAYS', 10, 1, 14),
      maxGuests: setting('AI_TOUR_MAX_GUESTS', 12, 1, 30),
      maxDestinations: setting('AI_TOUR_MAX_DESTINATIONS', 3, 1, 5),
    };
    this.demo = config.get<string>('AI_TOUR_DEMO_MODE') === 'true';
  }

  onModuleInit() {
    if (!this.configured) return;
    this.timer = setInterval(() => this.kick(), 2000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private get configured() {
    try {
      const url = new URL(this.webhook);
      return (
        ['https:', 'http:'].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.hash &&
        this.webhookSecret.length >= 24 &&
        this.callbackSecret.length >= 32 &&
        this.callbackSecret !== this.webhookSecret
      );
    } catch {
      return false;
    }
  }

  configuration() {
    return {
      ...this.limits,
      configured: this.configured,
      demo: this.demo,
      sources: this.research.availableSources,
    };
  }

  async generate(
    userId: number,
    key: string,
    input: unknown,
    transaction?: Transaction,
  ) {
    const request = normalizeRequest(input, this.limits);
    const places = await this.destinations.findAll({
      where: request.suggestDestination
        ? {}
        : { destination_id: { [Op.in]: request.destinationIds } },
      attributes: ['destination_id', 'name', 'thumbnail_url'],
      order: [['name', 'ASC']],
      limit: request.suggestDestination ? 30 : undefined,
      raw: true,
      transaction,
    });
    if (
      !places.length ||
      (!request.suggestDestination &&
        places.length !== request.destinationIds.length)
    ) {
      throw new BadRequestException(
        'Không tìm thấy đầy đủ các điểm đến trong TripHeaven.',
      );
    }
    const destinations = places.map((row) => ({
      id: row.destination_id,
      name: row.name,
      image: row.thumbnail_url || null,
    }));
    return this.enqueue(
      userId,
      key,
      request,
      destinations,
      undefined,
      undefined,
      transaction,
    );
  }

  async revise(userId: number, tourId: string, key: string, input: unknown) {
    const data = object(input);
    const tour = await this.ownedTour(userId, tourId);
    const version = intValue(
      data.version,
      'Phiên bản',
      1,
      Number.MAX_SAFE_INTEGER,
    );
    const service = data.service as RevisableService | undefined;
    if (
      service !== undefined &&
      (data.day !== undefined || !revisableServices.includes(service))
    ) {
      throw new BadRequestException('Nhóm dịch vụ cần cập nhật không hợp lệ.');
    }
    const revision: Revision =
      service !== undefined
        ? { tourId, version, service, instruction: '' }
        : {
            tourId,
            version,
            day: intValue(
              data.day,
              'Ngày cần tạo lại',
              1,
              tour.request.durationDays,
            ),
            instruction: textValue(
              data.instruction,
              'Yêu cầu tạo lại',
              360,
              true,
            ),
          };
    const existing = await this.jobs.findOne({
      where: { userId, requestKey: key },
    });
    if (existing) {
      if (
        this.fingerprint(existing.revision || null) !==
        this.fingerprint(revision)
      ) {
        throw new ConflictException(
          'Mã gửi lại đã được dùng với yêu cầu khác.',
        );
      }
      return this.publicJob(existing);
    }
    if (version !== tour.version)
      throw new ConflictException('Tour đã thay đổi. Tải lại để xem bản mới.');
    if (tour.request.startDate < localToday())
      throw new BadRequestException('Chuyến đi đã qua ngày khởi hành.');
    await this.assertNotBooked(tourId);
    return this.enqueue(
      userId,
      key,
      tour.request,
      tour.plan.destinations,
      revision,
      tour.plan,
    );
  }

  private async enqueue(
    userId: number,
    key: string,
    request: TourRequest,
    destinations: DestinationRef[],
    revision?: Revision,
    plan?: TourPlan,
    existingTransaction?: Transaction,
  ) {
    if (!this.configured)
      throw new ServiceUnavailableException(
        'Tính năng tạo tour đang chờ kết nối n8n.',
      );
    const create = async (transaction: Transaction) => {
      await this.lockOwner(userId, transaction);
      const existing = await this.jobs.findOne({
        where: { userId, requestKey: key },
        transaction,
      });
      if (existing) {
        if (
          this.fingerprint(existing.request) !== this.fingerprint(request) ||
          this.fingerprint(existing.revision || null) !==
            this.fingerprint(revision || null)
        ) {
          throw new ConflictException(
            'Mã gửi lại đã được dùng với yêu cầu khác.',
          );
        }
        return existing;
      }
      await this.checkOwnerLimit(userId, transaction);
      return this.jobs.create(
        {
          userId,
          requestKey: key,
          request,
          destinations,
          revision,
          status: 'QUEUED',
          tasks: setTasks('PENDING'),
          deadlineAt: new Date(Date.now() + this.timeout),
          demo: plan?.demo ?? this.demo,
          ...(plan ? { candidates: plan.sources, draft: draftOf(plan) } : {}),
        },
        { transaction },
      );
    };
    const job = await (existingTransaction
      ? create(existingTransaction)
      : this.db.transaction(create));
    if (existingTransaction)
      existingTransaction.afterCommit(() => {
        this.kick();
      });
    else this.kick();
    return this.publicJob(job);
  }

  private fingerprint(value: unknown): string {
    if (value === null || typeof value !== 'object')
      return JSON.stringify(value);
    if (Array.isArray(value))
      return '[' + value.map((item) => this.fingerprint(item)).join(',') + ']';
    return (
      '{' +
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(
          ([key, item]) => JSON.stringify(key) + ':' + this.fingerprint(item),
        )
        .join(',') +
      '}'
    );
  }

  async getJob(userId: number, id: string) {
    const job = await this.findJob(userId, id);
    if (
      job.deadlineAt.getTime() <= Date.now() &&
      activeStatuses.includes(job.status)
    ) {
      await this.jobs.update(
        {
          status: 'TIMED_OUT',
          completedAt: new Date(),
          error: 'Thời gian tạo tour đã hết. Bạn có thể thử lại.',
        },
        {
          where: {
            id,
            status: activeStatuses,
            deadlineAt: { [Op.lte]: new Date() },
          },
        },
      );
      await job.reload();
    }
    return this.publicJob(job);
  }

  async retry(userId: number, id: string) {
    if (!this.configured)
      throw new ServiceUnavailableException(
        'Tính năng tạo tour đang chờ kết nối n8n.',
      );
    const job = await this.db.transaction(async (transaction) => {
      await this.lockOwner(userId, transaction);
      const row = await this.findJob(userId, id, transaction);
      if (
        !['FAILED', 'TIMED_OUT', 'CANCELLED'].includes(row.status) ||
        row.attempt >= this.attempts
      ) {
        throw new ConflictException('Yêu cầu này hiện không thể thử lại.');
      }
      if (row.request.startDate < localToday())
        throw new BadRequestException('Chuyến đi đã qua ngày khởi hành.');
      await this.checkOwnerLimit(userId, transaction, true);
      const plan = row.revision
        ? await this.ownedTour(userId, row.revision.tourId, transaction)
        : null;
      if (plan && plan.version !== row.revision?.version)
        throw new ConflictException(
          'Tour đã đổi. Hãy gửi yêu cầu mới từ bản hiện tại.',
        );
      return row.update(
        {
          status: 'QUEUED',
          tasks: setTasks('PENDING'),
          stage: null,
          progress: { reports: {} },
          startedAt: null,
          completedAt: null,
          executionId: null,
          deadlineAt: new Date(Date.now() + this.timeout),
          error: null,
          attempt: row.attempt + 1,
          draft: plan ? draftOf(plan.plan) : null,
          candidates: plan?.plan.sources || [],
        },
        { transaction },
      );
    });
    this.kick();
    return this.publicJob(job);
  }

  async cancel(userId: number, id: string) {
    return this.db.transaction(async (transaction) => {
      const job = await this.findJob(userId, id, transaction);
      if (!activeStatuses.includes(job.status)) return this.publicJob(job);
      await job.update(
        { status: 'CANCELLED', completedAt: new Date() },
        { transaction },
      );
      return this.publicJob(job);
    });
  }

  async list(userId: number) {
    return (
      await this.tours.findAll({
        where: { userId },
        order: [['updated_at', 'DESC']],
        limit: 100,
      })
    ).map((tour) => ({
      id: tour.id,
      version: tour.version,
      saved: tour.saved,
      title: tour.plan.title,
      destinations: tour.plan.destinations,
      days: tour.request.durationDays,
      guests: tour.request.adults + tour.request.children,
      budget: this.currentPlan(tour).budget,
      demo: tour.plan.demo,
      createdAt: tour.createdAt,
      updatedAt: tour.updatedAt,
    }));
  }

  async getTour(userId: number, id: string) {
    return this.publicTour(await this.ownedTour(userId, id));
  }

  async editTour(userId: number, id: string, input: unknown) {
    const data = object(input);
    return this.db.transaction(async (transaction) => {
      const tour = await this.ownedTour(userId, id, transaction);
      if (
        intValue(data.version, 'Phiên bản', 1, Number.MAX_SAFE_INTEGER) !==
        tour.version
      ) {
        throw new ConflictException(
          'Tour đã thay đổi. Tải lại để xem bản mới.',
        );
      }
      const saved = data.saved ?? tour.saved;
      if (typeof saved !== 'boolean')
        throw new BadRequestException('Trạng thái lưu không hợp lệ.');
      const materialFields = [
        'title',
        'days',
        'selectedRefs',
        'budgetAmount',
        'localTransport',
      ];
      if (!materialFields.some((field) => data[field] !== undefined)) {
        if (saved !== tour.saved) await tour.update({ saved }, { transaction });
        return this.publicTour(tour);
      }
      await this.assertNotBooked(id, transaction);
      const request = { ...tour.request };
      if (data.budgetAmount !== undefined) {
        request.budgetAmount = intValue(
          data.budgetAmount,
          'Ngân sách',
          1,
          1_000_000_000,
        );
        request.totalBudget =
          request.budgetBasis === 'PER_PERSON'
            ? request.budgetAmount * (request.adults + request.children)
            : request.budgetAmount;
      }
      if (data.localTransport !== undefined)
        request.localTransport = textValue(
          data.localTransport,
          'Di chuyển tại điểm đến',
          100,
        );
      const plan = validatePlan(
        {
          title: data.title ?? tour.plan.title,
          summary: tour.plan.summary,
          days: data.days ?? tour.plan.days,
          selectedRefs: data.selectedRefs ?? tour.plan.selectedRefs,
        },
        request,
        tour.plan.destinations,
        tour.plan.sources,
        { userEdit: true, demo: tour.plan.demo },
      );
      await tour.update(
        { request, plan, saved, version: tour.version + 1 },
        { transaction },
      );
      return this.publicTour(tour);
    });
  }

  async removeTour(userId: number, id: string) {
    return this.db.transaction(async (transaction) => {
      const tour = await this.ownedTour(userId, id, transaction);
      await this.assertNotBooked(id, transaction, true);
      await tour.destroy({ transaction });
      return { deleted: true };
    });
  }

  private async assertNotBooked(
    tourId: string,
    transaction?: Transaction,
    includeCancelled = false,
  ) {
    const booking = await Booking.findOne({
      attributes: ['booking_id'],
      where: includeCancelled
        ? {}
        : { status: { [Op.ne]: BookingStatus.Cancelled } },
      include: [
        {
          model: AiTourQuote,
          as: 'ai_tour_quote',
          required: true,
          where: { tourId },
          attributes: [],
        },
      ],
      transaction,
    });
    if (booking)
      throw new ConflictException(
        'Lịch trình đã liên kết với đơn đặt tour. Hãy tạo lịch trình mới để thay đổi dịch vụ.',
      );
  }

  private async lockOwner(userId: number, transaction: Transaction) {
    await this.db.query('SELECT pg_advisory_xact_lock(54127, :userId)', {
      replacements: { userId },
      transaction,
    });
  }

  private async checkOwnerLimit(
    userId: number,
    transaction: Transaction,
    retry = false,
  ) {
    const now = new Date();
    const active = await this.jobs.count({
      where: { userId, status: activeStatuses, deadlineAt: { [Op.gt]: now } },
      transaction,
    });
    if (active >= this.perUser)
      throw new ConflictException(
        'Bạn đang có yêu cầu tạo tour. Chờ hoàn thành hoặc hủy yêu cầu đang chạy.',
      );
    const recent = await this.jobs.count({
      where: {
        userId,
        createdAt: { [Op.gte]: new Date(Date.now() - 3_600_000) },
      },
      transaction,
    });
    if (recent >= this.hourlyRequests + Number(retry))
      throw new ConflictException(
        'Bạn đã đạt giới hạn tạo tour trong một giờ.',
      );
  }

  private async findJob(userId: number, id: string, transaction?: Transaction) {
    const row = await this.jobs.findOne({
      where: { id, userId },
      transaction,
      lock: transaction?.LOCK.UPDATE,
    });
    if (!row) throw new NotFoundException('Không tìm thấy yêu cầu tạo tour.');
    return row;
  }

  private async ownedTour(
    userId: number,
    id: string,
    transaction?: Transaction,
  ) {
    const row = await this.tours.findOne({
      where: { id, userId },
      transaction,
      lock: transaction?.LOCK.UPDATE,
    });
    if (!row) throw new NotFoundException('Không tìm thấy tour.');
    return row;
  }

  private publicJob(job: AiTourJob) {
    return {
      id: job.id,
      status: job.status,
      tasks: { ...setTasks('SKIPPED'), ...job.tasks },
      stage: job.stage,
      progress: {
        reports: job.progress?.reports || {},
        quality: job.progress?.quality,
        advice: job.progress?.advice,
        event: job.progress?.event
          ? {
              taskType: job.progress.event.taskType,
              messageCode: job.progress.event.messageCode,
              occurredAt: job.progress.event.occurredAt,
              sequenceNumber: job.progress.event.sequenceNumber,
            }
          : undefined,
      },
      attempt: job.attempt,
      request: job.request,
      destinations: job.destinations,
      tourId: job.tourId,
      error: job.error,
      demo: job.demo,
      createdAt: job.createdAt,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      revision: job.revision
        ? { day: job.revision.day, service: job.revision.service }
        : null,
      canRetry:
        ['FAILED', 'TIMED_OUT', 'CANCELLED'].includes(job.status) &&
        job.attempt < this.attempts,
    };
  }

  private currentPlan(tour: CustomTour) {
    const checked = validatePlan(
      tour.plan,
      tour.request,
      tour.plan.destinations,
      tour.plan.sources,
      { userEdit: true, demo: tour.plan.demo, at: Date.now() },
    );
    return {
      ...checked,
      routeChecks: tour.plan.routeChecks,
      routeWarnings: tour.plan.routeWarnings,
      warnings: [
        ...new Set([...checked.warnings, ...(tour.plan.routeWarnings || [])]),
      ],
    };
  }

  private publicTour(tour: CustomTour) {
    return {
      id: tour.id,
      saved: tour.saved,
      version: tour.version,
      request: tour.request,
      plan: { ...this.currentPlan(tour), generatedAt: tour.plan.generatedAt },
      createdAt: tour.createdAt,
      updatedAt: tour.updatedAt,
    };
  }

  private kick() {
    if (this.pumping) return;
    this.pumping = true;
    void this.dispatch()
      .catch(() => this.logger.warn('Could not dispatch pending AI tour jobs.'))
      .finally(() => {
        this.pumping = false;
      });
  }

  private async dispatch() {
    const now = new Date();
    await this.jobs.update(
      {
        status: 'TIMED_OUT',
        completedAt: now,
        error: 'Thời gian tạo tour đã hết. Bạn có thể thử lại.',
      },
      { where: { status: activeStatuses, deadlineAt: { [Op.lte]: now } } },
    );
    const pending = await this.db.transaction(async (transaction) => {
      await this.db.query('SELECT pg_advisory_xact_lock(54128, 0)', {
        transaction,
      });
      const running = await this.jobs.count({
        where: { status: 'RUNNING' },
        transaction,
      });
      if (running >= this.totalConcurrent) return [];
      const rows = await this.jobs.findAll({
        where: { status: 'QUEUED' },
        order: [['created_at', 'ASC']],
        limit: this.totalConcurrent - running,
        transaction,
        lock: transaction.LOCK.UPDATE,
        skipLocked: true,
      });
      for (const job of rows)
        await job.update(
          { status: 'RUNNING', startedAt: now },
          { transaction },
        );
      return rows;
    });
    await Promise.all(
      pending.map(async (job) => {
        const token = jobCapability(
          this.callbackSecret,
          job.id,
          job.attempt,
          job.deadlineAt.getTime(),
        );
        try {
          const request = job.request;
          await axios.post(
            this.webhook,
            {
              schemaVersion: 1,
              jobId: job.id,
              attempt: job.attempt,
              deadlineAt: job.deadlineAt.toISOString(),
              callbackToken: token,
              revision: Boolean(job.revision),
              startDate: request.startDate,
              endDate: request.endDate,
              durationDays: request.durationDays,
              departure: redactContact(request.departure),
              destinations: job.destinations.map(({ id, name }) => ({
                id,
                name,
              })),
              travellers: {
                adults: request.adults,
                children: request.children,
              },
              transport: request.transport,
              ...(request.flightType ? { flightType: request.flightType } : {}),
              suggestDestination: request.suggestDestination,
              lodging: request.lodging,
              totalBudget: request.totalBudget,
              currency: request.currency,
              locale: request.locale,
            },
            {
              headers: { 'X-TripHeaven-Webhook-Secret': this.webhookSecret },
              timeout: 8_000,
              maxRedirects: 0,
              maxContentLength: 100_000,
            },
          );
        } catch (error) {
          // A timeout can occur after delivery. Only fail requests definitively rejected by the workflow host.
          const status = axios.isAxiosError(error)
            ? error.response?.status
            : undefined;
          if (status && status >= 400) {
            await this.jobs.update(
              {
                status: 'FAILED',
                error: workflowError,
                completedAt: new Date(),
              },
              {
                where: {
                  id: job.id,
                  attempt: job.attempt,
                  status: 'RUNNING',
                  executionId: null,
                },
              },
            );
          } else if (
            axios.isAxiosError(error) &&
            error.code === 'ECONNREFUSED'
          ) {
            await this.jobs.update(
              {
                status: 'FAILED',
                error: workflowError,
                completedAt: new Date(),
              },
              {
                where: {
                  id: job.id,
                  attempt: job.attempt,
                  status: 'RUNNING',
                  executionId: null,
                },
              },
            );
          }
        }
      }),
    );
  }

  async workflowStep(id: string, token: string, input: unknown) {
    const data = object(input);
    const attempt = intValue(data.attempt, 'Lần chạy', 1, 5);
    const executionId = textValue(data.executionId, 'Mã workflow', 64, true);
    const step = textValue(data.step, 'Bước xử lý', 30, true) as WorkflowStep;
    if (!workflowSteps.includes(step))
      throw new BadRequestException('Bước xử lý không hợp lệ.');
    const event = parseWorkflowEvent(
      data.event,
      id,
      attempt,
      executionId,
      step,
    );
    const job = await this.db.transaction(async (transaction) => {
      const row = await this.jobs.findByPk(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (
        !row ||
        !this.configured ||
        !capabilityMatches(
          token,
          jobCapability(
            this.callbackSecret,
            id,
            attempt,
            row.deadlineAt.getTime(),
          ),
        )
      )
        throw new UnauthorizedException('Xác thực workflow không thành công.');
      if (
        row.attempt !== attempt ||
        row.deadlineAt.getTime() <= Date.now() ||
        terminalStatuses.includes(row.status)
      )
        return null;
      if (
        row.status !== 'RUNNING' ||
        (row.executionId && row.executionId !== executionId)
      )
        throw new ConflictException('Phiên workflow không còn hợp lệ.');
      const progress: JobProgress = row.progress || { reports: {} };
      if (progress.event && !event)
        throw new BadRequestException(
          'Sự kiện workflow cần đúng phiên bản của job.',
        );
      if (hasEventAlreadyArrived(progress, event)) return null;
      const nextProgress = event ? { ...progress, event } : progress;
      if (step === 'start') {
        if (!row.executionId) {
          const states = { ...row.tasks };
          if (row.revision)
            for (const task of [
              'supervisor',
              'discovery',
              ...researchTasks,
              'optimizer',
            ] as const)
              states[task] = 'SKIPPED';
          if (!event || !row.request.suggestDestination)
            states.discovery = 'SKIPPED';
          if (!event) states.quality = 'SKIPPED';
          if (!['AIR', 'AUTO'].includes(row.request.transport))
            states.flight = 'SKIPPED';
          if (!row.request.lodging) states.hotel = 'SKIPPED';
          await row.update(
            { executionId, tasks: states, progress: nextProgress },
            { transaction },
          );
        }
        return null;
      }
      if (step === 'error') {
        await row.update(
          {
            status: 'FAILED',
            error: workflowError,
            completedAt: new Date(),
            progress: nextProgress,
          },
          { transaction },
        );
        this.logger.warn({
          jobId: id,
          attempt,
          executionId,
          status: 'FAILED',
          code: 'CALLBACK_FAILURE',
        });
        return null;
      }
      if (!row.executionId)
        throw new ConflictException('Workflow chưa khởi tạo.');
      if (row.tasks[step] !== 'PENDING') return null;
      const priorTasks = tasks.slice(0, tasks.indexOf(step));
      if (
        priorTasks.some(
          (previous) =>
            !finalStatuses.includes(row.tasks[previous] ?? 'SKIPPED'),
        )
      )
        throw new ConflictException('Bước trước chưa hoàn thành.');
      await row.update(
        {
          stage: step,
          tasks: { ...row.tasks, [step]: 'RUNNING' },
          progress: nextProgress,
        },
        { transaction },
      );
      return row;
    });
    if (step === 'start' || step === 'error') return { acknowledged: true };
    const counts = workCounts();
    const started = Date.now();
    const retrievedAt = () => new Date().toISOString();
    if (!job)
      return {
        acknowledged: true,
        result: stepResult(
          id,
          step,
          {
            ...counts,
            status: 'SKIPPED',
            durationMs: 0,
            retrievedAt: retrievedAt(),
            candidatesCount: 0,
          },
          [],
        ),
      };

    let outcome: StepOutcome;
    let report: TaskReport;
    const makeReport = (result: StepOutcome): TaskReport => ({
      ...counts,
      status: result.status,
      durationMs: Date.now() - started,
      retrievedAt: retrievedAt(),
      candidatesCount: result.candidates?.length || 0,
      ...(result.code ? { code: result.code } : {}),
    });
    try {
      if (step === 'validation') {
        const quality = await measureWork(counts, () => this.finalQuality(job));
        if (!quality.plan) throw new BadRequestException(planError);
        outcome = { status: 'COMPLETED', quality: quality.report };
        report = makeReport(outcome);
        await this.finish(job, quality.plan, quality.report, report);
      } else {
        outcome = await measureWork(counts, () => this.runStep(job, step));
        report = makeReport(outcome);
        await this.commitStep(job, step, outcome, report);
      }
    } catch {
      outcome = { status: 'FAILED', code: 'TASK_FAILED' };
      report = makeReport(outcome);
      await this.commitStep(job, step, outcome, report);
    }
    this.logger.log({
      jobId: id,
      attempt,
      executionId,
      task: step,
      ...report,
      ...(outcome.quality ? { qualityPassed: outcome.quality.passed } : {}),
    });
    return {
      acknowledged: true,
      result: stepResult(
        id,
        step,
        report,
        outcome.candidates || [],
        outcome.quality,
      ),
    };
  }

  private async commitStep(
    job: AiTourJob,
    task: Task,
    outcome: StepOutcome,
    report: TaskReport,
  ) {
    await this.db.transaction(async (transaction) => {
      const row = await this.jobs.findByPk(job.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (
        !row ||
        row.attempt !== job.attempt ||
        row.deadlineAt.getTime() <= Date.now() ||
        row.status !== 'RUNNING'
      )
        return;
      const { status, changes, quality, advice } = outcome;
      const fatal =
        status === 'FAILED' && (task === 'validation' || task === 'planner');
      await row.update(
        {
          ...changes,
          progress: {
            ...row.progress,
            reports: { ...row.progress?.reports, [task]: report },
            ...(quality ? { quality } : {}),
            ...(advice ? { advice } : {}),
          },
          tasks: {
            ...row.tasks,
            ...((changes?.tasks as object) || {}),
            [task]: status,
          },
          ...(fatal
            ? { status: 'FAILED', error: planError, completedAt: new Date() }
            : {}),
        },
        { transaction },
      );
    });
  }

  private async runStep(job: AiTourJob, task: Task): Promise<StepOutcome> {
    if (task === 'supervisor') {
      try {
        const needsSeparateDiscovery = job.tasks.discovery === 'PENDING';
        const result = job.demo
          ? {
              destinations:
                job.request.suggestDestination && !needsSeparateDiscovery
                  ? job.destinations.slice(0, 1)
                  : job.destinations,
              researchFood: true,
            }
          : await this.agents.supervise(
              needsSeparateDiscovery
                ? { ...job.request, suggestDestination: false }
                : job.request,
              job.destinations,
            );
        return {
          status: 'COMPLETED',
          changes: {
            destinations: result.destinations,
            ...(result.researchFood ? {} : { tasks: { food: 'SKIPPED' } }),
          },
        };
      } catch {
        return {
          status: 'UNAVAILABLE',
          code: 'INVALID_MODEL_OUTPUT',
          changes: {
            destinations:
              job.request.suggestDestination &&
              job.tasks.discovery !== 'PENDING'
                ? job.destinations.slice(0, 1)
                : job.destinations,
          },
        };
      }
    }
    if (task === 'discovery') {
      try {
        const suggestion = job.demo
          ? job.destinations[0]
          : await this.agents.discover(job.request, job.destinations);
        return { status: 'COMPLETED', changes: { destinations: [suggestion] } };
      } catch {
        return {
          status: 'UNAVAILABLE',
          code: 'INVALID_MODEL_OUTPUT',
          changes: { destinations: job.destinations.slice(0, 1) },
        };
      }
    }
    if (researchTasks.includes(task as ResearchTask)) {
      const result = await this.research.run(task as ResearchTask, {
        request: job.request,
        destinations: job.destinations,
        demo: job.demo,
      });
      return {
        status: result.status,
        code: result.code,
        candidates: result.candidates,
        changes: {
          candidates: [
            ...new Map(
              [...job.candidates, ...result.candidates].map((item) => [
                item.ref,
                item,
              ]),
            ).values(),
          ],
        },
      };
    }
    if (task === 'planner') return this.plan(job);
    if (task === 'quality') {
      const { plan, report } = this.quality(job);
      const advice =
        this.advisoryReview && plan && !job.demo && !job.revision
          ? await this.agents.review(job.request, plan).catch(() => [])
          : undefined;
      const skipOptimizer =
        !report.repairable ||
        !this.optimizeRounds ||
        job.demo ||
        Boolean(job.revision);
      return {
        status: plan ? 'COMPLETED' : 'FAILED',
        quality: report,
        advice,
        ...(skipOptimizer
          ? { changes: { tasks: { optimizer: 'SKIPPED' } } }
          : {}),
      };
    }
    if (task === 'optimizer') return this.optimize(job);
    return { status: 'SKIPPED' };
  }

  private quality(job: AiTourJob, draft: unknown = job.draft) {
    return checkQuality(draft, job.request, job.destinations, job.candidates, {
      userEdit: Boolean(job.revision),
      demo: job.demo,
    });
  }

  private async finalQuality(job: AiTourJob) {
    let quality = this.quality(job);
    const verifier = this.routeResearch;
    if (!quality.plan || !verifier) return quality;
    let routes = await verifier.verify(quality.plan, job.request);
    const conflicts = () =>
      routes.routeChecks.some(
        (route) => route.travelMinutes > route.gapMinutes,
      );
    if (conflicts() && job.draft && !job.revision) {
      try {
        const draft = draftOf(quality.plan);
        const proposed = object(
          await this.agents.plan(
            job.request,
            job.destinations,
            job.candidates,
            { issues: routes.routeWarnings, draft },
          ),
        );
        const updated = this.quality(job, {
          ...proposed,
          title: draft.title,
          summary: draft.summary,
          selectedRefs: draft.selectedRefs,
        });
        const activities = (value: Draft) =>
          value.days.map((day) =>
            day.activities.map(({ title, ref }) => [title, ref]),
          );
        if (
          updated.plan &&
          updated.report.errors.length <= quality.report.errors.length &&
          JSON.stringify(activities(updated.plan)) ===
            JSON.stringify(activities(draft))
        ) {
          const checked = await verifier.verify(updated.plan, job.request);
          if (
            checked.routeChecks.length === routes.routeChecks.length &&
            checked.routeChecks.every(
              (route) => route.travelMinutes <= route.gapMinutes,
            )
          ) {
            quality = updated;
            routes = checked;
          }
        }
      } catch {
        // Keep the verified warning if the architect cannot repair the schedule.
      }
    }
    if (quality.plan) {
      Object.assign(quality.plan, routes);
      quality.plan.warnings = [
        ...new Set([...quality.plan.warnings, ...routes.routeWarnings]),
      ];
      quality.report.warnings.push(...routes.routeWarnings);
    }
    if (conflicts()) {
      quality.report.passed = false;
      quality.report.errors.push(
        'Thời gian di chuyển giữa một số hoạt động vượt khoảng trống của lịch.',
      );
    }
    return quality;
  }

  private validate(job: AiTourJob, draft: unknown) {
    return validatePlan(draft, job.request, job.destinations, job.candidates, {
      userEdit: Boolean(job.revision),
      demo: job.demo,
    });
  }

  private async plan(job: AiTourJob): Promise<StepOutcome> {
    if (job.revision && job.draft) {
      const revision = job.revision;
      if (revision.service)
        return this.refreshService(job, job.draft, revision.service);
      const day = job.demo
        ? {
            date: job.draft.days[revision.day - 1].date,
            activities: [
              {
                title: 'Thời gian tự do',
                description: '',
                start: '10:00',
                end: '12:00',
                ref: null,
              },
            ],
          }
        : await this.agents.revise(
            job.request,
            job.draft,
            revision,
            job.candidates,
          );
      // Validate the regenerated day under stricter AI source rules before combining it with user edits.
      const generated = validatePlan(
        {
          ...buildDraft(job.request, job.destinations, job.candidates),
          days: job.draft.days.map((item, index) =>
            index === revision.day - 1
              ? day
              : { date: item.date, activities: [] },
          ),
        },
        job.request,
        job.destinations,
        job.candidates,
      );
      const merged = {
        ...job.draft,
        days: job.draft.days.map((item, index) =>
          index === revision.day - 1 ? generated.days[index] : item,
        ),
      };
      return {
        status: 'COMPLETED',
        changes: { draft: draftOf(this.validate(job, merged)) },
      };
    }
    const baseline = buildDraft(job.request, job.destinations, job.candidates);
    if (job.demo) {
      baseline.selectedRefs = job.candidates
        .filter((item) => ['flight', 'hotel', 'transport'].includes(item.task))
        .map((item) => item.ref);
      return {
        status: 'COMPLETED',
        changes: { draft: draftOf(this.validate(job, baseline)) },
      };
    }
    try {
      const draft = await this.agents.plan(
        job.request,
        job.destinations,
        job.candidates,
      );
      const validated = this.validate(job, {
        ...draft,
        title: baseline.title,
        summary:
          'Kế hoạch ' +
          job.request.durationDays +
          ' ngày tại ' +
          job.destinations
            .map((place) => place.name)
            .join(', ')
            .slice(0, 350) +
          '. Kiểm tra các hoạt động và dịch vụ có nguồn trong lịch trình.',
      });
      if (validated.days.some((day) => !day.activities.length))
        throw new BadRequestException('Ngày chưa có hoạt động.');
      return { status: 'COMPLETED', changes: { draft: draftOf(validated) } };
    } catch {
      return {
        status: 'UNAVAILABLE',
        code: 'INVALID_MODEL_OUTPUT',
        changes: { draft: draftOf(this.validate(job, baseline)) },
      };
    }
  }

  private async refreshService(
    job: AiTourJob,
    draft: Draft,
    service: RevisableService,
  ): Promise<StepOutcome> {
    if (service === 'optimizer') {
      try {
        return await this.optimize(job);
      } catch {
        return { status: 'UNAVAILABLE' };
      }
    }
    const result = await this.research.run(service, {
      request: job.request,
      destinations: job.destinations,
      demo: job.demo,
    });
    if (!result.candidates.length)
      return {
        status: result.status === 'FAILED' ? 'UNAVAILABLE' : result.status,
      };
    const candidates = [
      ...job.candidates.filter((item) => item.task !== service),
      ...result.candidates,
    ];
    const selectedRefs = draft.selectedRefs.filter((ref) =>
      candidates.some((item) => item.ref === ref),
    );
    const draftInput = { ...draft, selectedRefs };
    try {
      validatePlan(draftInput, job.request, job.destinations, candidates, {
        userEdit: true,
        demo: job.demo,
      });
    } catch {
      draftInput.selectedRefs = selectedRefs.filter(
        (ref) => !result.candidates.some((item) => item.ref === ref),
      );
    }
    return { status: 'COMPLETED', changes: { draft: draftInput, candidates } };
  }

  private async optimize(job: AiTourJob): Promise<StepOutcome> {
    if (!job.draft || !this.optimizeRounds || job.demo)
      return { status: 'SKIPPED' };
    const initial = this.quality(job);
    if (!initial.plan || !initial.report.repairable)
      return { status: 'SKIPPED' };
    let current = initial.plan;
    for (
      let round = 0;
      round < this.optimizeRounds && current.budget.remaining < 0;
      round++
    ) {
      trackWork('optimizationRounds');
      const output = await this.agents.optimize(
        job.request,
        current,
        job.candidates,
        this.quality(job, current).report.errors,
      );

      const next = this.validate(job, {
        ...draftOf(current),
        selectedRefs: output.selectedRefs,
      });
      const oldTasks = current.selectedServices
        .map((item) => item.task)
        .sort()
        .join();
      const newTasks = next.selectedServices
        .map((item) => item.task)
        .sort()
        .join();
      const priced = current.costItems.map((item) => item.category);
      if (
        oldTasks !== newTasks ||
        priced.some(
          (category) =>
            !next.costItems.some((item) => item.category === category),
        ) ||
        next.budget.knownTotal >= current.budget.knownTotal
      )
        break;
      current = next;
    }
    return {
      status: 'COMPLETED',
      changes: { draft: draftOf(current) },
      quality: this.quality(job, current).report,
    };
  }

  private async finish(
    job: AiTourJob,
    plan: TourPlan,
    quality: QualityReport,
    report: TaskReport,
  ) {
    await this.db.transaction(async (transaction) => {
      const row = await this.jobs.findByPk(job.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (
        !row ||
        row.status !== 'RUNNING' ||
        row.attempt !== job.attempt ||
        row.deadlineAt.getTime() <= Date.now()
      )
        return;
      let tour: CustomTour;
      if (row.revision) {
        tour = await this.ownedTour(
          row.userId,
          row.revision.tourId,
          transaction,
        );
        if (tour.version !== row.revision.version)
          throw new ConflictException(
            'Tour đã thay đổi trong khi đang tạo lại.',
          );
        await this.assertNotBooked(tour.id, transaction);
        await tour.update({ plan, version: tour.version + 1 }, { transaction });
      } else {
        tour = await this.tours.create(
          { userId: row.userId, request: row.request, plan },
          { transaction },
        );
      }
      const partial =
        !quality.passed ||
        plan.budget.missing.length ||
        Object.values(row.tasks).some(
          (status) => status === 'FAILED' || status === 'UNAVAILABLE',
        );
      const status: JobStatus = partial ? 'PARTIALLY_COMPLETED' : 'COMPLETED';
      await row.update(
        {
          status,
          tourId: tour.id,
          tasks: { ...row.tasks, validation: 'COMPLETED' },
          progress: {
            ...row.progress,
            quality,
            reports: { ...row.progress?.reports, validation: report },
          },
          completedAt: new Date(),
        },
        { transaction },
      );
      this.logger.log({
        jobId: row.id,
        attempt: row.attempt,
        executionId: row.executionId,
        status,
        durationMs: row.startedAt
          ? Date.now() - row.startedAt.getTime()
          : undefined,
        failedTasks: Object.values(row.tasks).filter(
          (task) => task === 'FAILED' || task === 'UNAVAILABLE',
        ).length,
      });
    });
  }
}
