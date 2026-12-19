import { isAxiosError } from "axios";
import api from "../../services/api";
import type {
  DestinationRef,
  JobStatus,
  Limits,
  PlanDay,
  RevisableService,
  Task,
  TaskStatus,
  TourPlan,
  TourRequest,
} from "../../../backend/src/modules/ai-tours/ai-tour.contract";
import type {
  JobProgress,
  WorkflowEvent,
} from "../../../backend/src/modules/ai-tours/ai-tour-progress";

export type TourForm = Omit<
  TourRequest,
  "durationDays" | "totalBudget" | "locale"
>;
export type TourConfig = Limits & {
  configured: boolean;
  demo: boolean;
  sources?: { serpApi: boolean; googleRoutes: boolean };
};
export interface TourJob {
  id: string;
  status: JobStatus;
  tasks: Record<Task, TaskStatus>;
  stage: string | null;
  request: TourRequest;
  destinations: DestinationRef[];
  attempt: number;
  error: string | null;
  canRetry: boolean;
  tourId: string | null;
  demo: boolean;
  progress?: Omit<JobProgress, "event"> & {
    event?: Pick<
      WorkflowEvent,
      "taskType" | "messageCode" | "occurredAt" | "sequenceNumber"
    >;
  };
  revision: { day?: number; service?: RevisableService } | null;
}
export interface PersonalTour {
  id: string;
  request: TourRequest;
  plan: TourPlan;
  version: number;
  saved: boolean;
  updatedAt: string;
}
export interface TourListItem {
  id: string;
  title: string;
  destinations: DestinationRef[];
  days: number;
  guests: number;
  budget: TourPlan["budget"];
  createdAt: string;
  updatedAt: string;
  saved: boolean;
  demo: boolean;
}
export interface TourEdit {
  version: number;
  title?: string;
  saved?: boolean;
  days?: PlanDay[];
  selectedRefs?: string[];
  budgetAmount?: number;
  localTransport?: string;
}

export const tourApi = {
  config: () =>
    api
      .get<{ data: TourConfig }>("/ai-tours/configuration")
      .then((res) => res.data.data),
  generate: (form: TourForm, key: string) =>
    api
      .post<{
        data: TourJob;
      }>("/ai-tours/generate", form, { headers: { "Idempotency-Key": key } })
      .then((res) => res.data.data),
  job: (id: string, signal?: AbortSignal) =>
    api
      .get<{ data: TourJob }>("/ai-tours/jobs/" + id, { signal })
      .then((res) => res.data.data),
  jobAction: (id: string, action: "retry" | "cancel") =>
    api
      .post<{ data: TourJob }>("/ai-tours/jobs/" + id + "/" + action)
      .then((res) => res.data.data),
  tour: (id: string) =>
    api
      .get<{ data: PersonalTour }>("/ai-tours/" + id)
      .then((res) => res.data.data),
  edit: (id: string, edit: TourEdit) =>
    api
      .patch<{ data: PersonalTour }>("/ai-tours/" + id, edit)
      .then((res) => res.data.data),
  list: () =>
    api.get<{ data: TourListItem[] }>("/ai-tours").then((res) => res.data.data),
  remove: (id: string) => api.delete("/ai-tours/" + id),
  regenerate: (
    id: string,
    body: { version: number } & (
      | { day: number; instruction: string }
      | { service: RevisableService }
    ),
    key: string,
  ) =>
    api
      .post<{
        data: TourJob;
      }>("/ai-tours/" + id + "/regenerate", body, {
        headers: { "Idempotency-Key": key },
      })
      .then((res) => res.data.data),
};

export function tourError(error: unknown) {
  if (isAxiosError(error) && typeof error.response?.data?.message === "string")
    return error.response.data.message;
  return "Hiện chưa thể xử lý yêu cầu. Vui lòng thử lại.";
}

export type TripDraft = Partial<TourForm & { durationDays: number }>;
export interface TourConversation {
  id: string;
  version: number;
  draft: TripDraft;
  ready: boolean;
  jobId: string | null;
  request?: TourRequest;
  missingFields: string[];
  prompt: string | null;
  suggestions: string[];
  messages: Array<{ id: string; role: "user" | "assistant"; content: string }>;
}

const conversationsPath = "/ai-tours/conversations";
const conversationData = (res: { data: { data: TourConversation } }) => res.data.data;
export const conversationApi = {
  latest: () => api.get<{ data: TourConversation | null }>(conversationsPath).then(res => res.data.data),
  get: (id: string) => api.get(conversationsPath + "/" + id).then(conversationData),
  create: (draft: TripDraft = {}) => api.post(conversationsPath, { draft }).then(conversationData),
  send: (state: TourConversation, message: string, requestId: string) =>
    api.post(conversationsPath + "/" + state.id + "/messages/" + requestId, {
      message, version: state.version,
    }).then(conversationData),
  patch: (state: TourConversation, draft: Record<string, unknown>) =>
    api.patch(conversationsPath + "/" + state.id + "/draft", { draft, version: state.version }).then(conversationData),
  confirm: (state: TourConversation) =>
    api.post<{ data: { jobId: string } }>(conversationsPath + "/" + state.id + "/confirm", {
      version: state.version, confirmed: true,
    }).then(res => res.data.data),
  remove: (id: string) => api.delete(conversationsPath + "/" + id),
};
