import { AsyncLocalStorage } from 'node:async_hooks';
import { BadRequestException } from '@nestjs/common';
import { object, tasks } from './ai-tour.contract';
import type { Candidate, Task, TaskStatus } from './ai-tour.contract';

export const workflowSteps = ['start', ...tasks, 'error'] as const;
export type WorkflowStep = (typeof workflowSteps)[number];
export const failureCodes = [
  'MISSING_CONFIGURATION',
  'NO_RESULTS',
  'PROVIDER_TIMEOUT',
  'RATE_LIMIT',
  'PROVIDER_AUTH',
  'PROVIDER_FAILURE',
  'INVALID_MODEL_OUTPUT',
  'TASK_FAILED',
  'CALLBACK_FAILURE',
  'PROVIDER_PARTIAL',
] as const;
export type FailureCode = (typeof failureCodes)[number];

export interface WorkflowEvent {
  schemaVersion: 1;
  eventId: string;
  jobId: string;
  taskId: string;
  executionId: string;
  stage: WorkflowStep;
  taskType: WorkflowStep;
  status: 'RUNNING' | 'FAILED';
  messageCode: 'STEP_STARTED' | 'CALLBACK_FAILURE';
  occurredAt: string;
  attempt: number;
  sequenceNumber: number;
}

export interface WorkCounts {
  providerRequests: number;
  aiRequests: number;
  providerRetries: number;
  optimizationRounds: number;
}

export interface TaskReport extends WorkCounts {
  status: TaskStatus;
  durationMs: number;
  retrievedAt: string;
  candidatesCount: number;
  code?: FailureCode;
}

export interface QualityReport {
  passed: boolean;
  errors: string[];
  warnings: string[];
  repairable: boolean;
  missingData: string[];
  validationSummary: string;
}

export interface JobProgress {
  event?: WorkflowEvent;
  reports: Partial<Record<Task, TaskReport>>;
  quality?: QualityReport;
  advice?: string[];
}

export function parseWorkflowEvent(
  input: unknown,
  jobId: string,
  attempt: number,
  executionId: string,
  step: WorkflowStep,
): WorkflowEvent | undefined {
  if (input === undefined) return undefined; // Existing exported workflows can finish their current jobs.
  const event = object(input, 'Sự kiện workflow');
  const sequenceNumber = workflowSteps.indexOf(step) + 1;
  const taskId = jobId + ':' + step;
  const failed = step === 'error';
  const status = failed ? 'FAILED' : 'RUNNING';
  const messageCode = failed ? 'CALLBACK_FAILURE' : 'STEP_STARTED';
  const occurredAt = event.occurredAt;
  if (
    event.schemaVersion !== 1 ||
    event.jobId !== jobId ||
    event.taskId !== taskId ||
    event.executionId !== executionId ||
    event.attempt !== attempt ||
    event.stage !== step ||
    event.taskType !== step ||
    event.sequenceNumber !== sequenceNumber ||
    event.eventId !== executionId + ':' + attempt + ':' + step ||
    event.status !== status ||
    event.messageCode !== messageCode ||
    typeof occurredAt !== 'string' ||
    !Number.isFinite(Date.parse(occurredAt)) ||
    Math.abs(Date.parse(occurredAt) - Date.now()) > 16 * 60_000
  )
    throw new BadRequestException('Sự kiện workflow không hợp lệ.');
  return {
    schemaVersion: 1,
    eventId: event.eventId,
    jobId,
    taskId,
    executionId,
    stage: step,
    taskType: step,
    status,
    messageCode,
    occurredAt,
    attempt,
    sequenceNumber,
  };
}

export function hasEventAlreadyArrived(
  progress: JobProgress,
  event: WorkflowEvent | undefined,
) {
  return Boolean(
    event &&
      progress.event &&
      progress.event.attempt === event.attempt &&
      progress.event.sequenceNumber >= event.sequenceNumber,
  );
}

const measurement = new AsyncLocalStorage<WorkCounts>();
export const workCounts = (): WorkCounts => ({
  providerRequests: 0,
  aiRequests: 0,
  providerRetries: 0,
  optimizationRounds: 0,
});
export const measureWork = <T>(counts: WorkCounts, run: () => T) =>
  measurement.run(counts, run);
export function trackWork(key: keyof WorkCounts) {
  const counts = measurement.getStore();
  if (counts) counts[key] += 1;
}

export function stepResult(
  jobId: string,
  specialistType: Task,
  report: TaskReport,
  candidates: Candidate[],
  quality?: QualityReport,
) {
  const status = {
    PENDING: 'SKIPPED',
    RUNNING: 'SKIPPED',
    SKIPPED: 'SKIPPED',
    COMPLETED: 'SUCCESS',
    UNAVAILABLE: 'PARTIAL',
    FAILED: 'FAILED',
  }[report.status];
  return {
    schemaVersion: 1 as const,
    jobId,
    taskId: jobId + ':' + specialistType,
    specialistType,
    status,
    candidates,
    sources: candidates.map(
      ({
        ref,
        source,
        providerId,
        offerId,
        url,
        retrievedAt,
        expiresAt,
        refreshAfter,
        dataStatus,
        cost,
      }) => ({
        ref,
        source,
        providerId,
        offerId,
        url,
        retrievedAt,
        expiresAt,
        refreshAfter,
        dataStatus,
        cost,
      }),
    ),
    warnings: report.code && status !== 'FAILED' ? [report.code] : [],
    errors: report.code && status === 'FAILED' ? [report.code] : [],
    retrievedAt: report.retrievedAt,
    executionDuration: report.durationMs,
    ...(quality ? { quality } : {}),
  };
}
