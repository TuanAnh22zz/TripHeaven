import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBed,
  faCalendarDays,
  faCar,
  faCheck,
  faClipboardCheck,
  faCompass,
  faLocationDot,
  faMugHot,
  faPeopleGroup,
  faPlane,
  faRoute,
  faTicket,
  faWallet,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import type { FailureCode } from "../../../backend/src/modules/ai-tours/ai-tour-progress";
import {
  TourLogin,
  TourShell,
  categoryNames,
  cover,
  money,
  panel,
  primary,
  secondary,
  shortDate,
} from "./AiTourUi";
import { tourApi, tourError } from "./ai-tour-api";
import type { TourJob } from "./ai-tour-api";

const specialists = {
  supervisor: {
    title: "Điều phối chuyến đi",
    specialist: "Travel Supervisor",
    icon: faWandMagicSparkles,
  },
  discovery: {
    title: "Gợi ý điểm đến",
    specialist: "Destination Discovery",
    icon: faCompass,
  },
  flight: {
    title: "Tìm chuyến bay",
    specialist: "Flight Specialist",
    icon: faPlane,
  },
  hotel: { title: "Tìm chỗ ở", specialist: "Hotel Specialist", icon: faBed },
  destination: {
    title: "Tra cứu điểm đến",
    specialist: "Destination Specialist",
    icon: faLocationDot,
  },
  food: {
    title: "Tìm lựa chọn ăn uống",
    specialist: "Food Specialist",
    icon: faMugHot,
  },
  transport: {
    title: "Kiểm tra di chuyển",
    specialist: "Transport Specialist",
    icon: faCar,
  },
  activity: {
    title: "Tìm hoạt động",
    specialist: "Activity Specialist",
    icon: faTicket,
  },
  planner: {
    title: "Lập lịch trình",
    specialist: "Itinerary Architect",
    icon: faRoute,
  },
  quality: {
    title: "Kiểm định lịch trình",
    specialist: "Quality Assurance",
    icon: faClipboardCheck,
  },
  optimizer: {
    title: "So khớp ngân sách",
    specialist: "Budget Optimizer",
    icon: faWallet,
  },
  validation: {
    title: "Kiểm tra và lưu tour",
    specialist: "Result Delivery",
    icon: faCheck,
  },
} as const;
type Task = keyof typeof specialists;
const groups: { title: string; tasks: Task[] }[] = [
  { title: "Chuẩn bị yêu cầu", tasks: ["supervisor", "discovery"] },
  {
    title: "Tìm dữ liệu chuyến đi",
    tasks: ["flight", "hotel", "destination", "food", "transport", "activity"],
  },
  {
    title: "Lên lịch và kiểm tra",
    tasks: ["planner", "quality", "optimizer", "validation"],
  },
];

const taskLabels = {
  PENDING: "Đang chờ",
  RUNNING: "Đang xử lý",
  COMPLETED: "Hoàn tất",
  UNAVAILABLE: "Chưa có dữ liệu",
  FAILED: "Gặp lỗi",
  SKIPPED: "Đã bỏ qua",
};
const jobLabels = {
  QUEUED: "Đang chờ đến lượt",
  RUNNING: "Đang chuẩn bị lịch trình",
  COMPLETED: "Lịch trình đã sẵn sàng",
  PARTIALLY_COMPLETED: "Đã có lịch trình với dữ liệu hiện tại",
  FAILED: "Chưa thể tạo lịch trình",
  TIMED_OUT: "Đã hết thời gian chờ",
  CANCELLED: "Yêu cầu đã hủy",
};
const messages: Record<FailureCode, string> = {
  MISSING_CONFIGURATION: "Nguồn dữ liệu chưa được kết nối.",
  NO_RESULTS: "Chưa có kết quả phù hợp với lựa chọn.",
  PROVIDER_TIMEOUT: "Nguồn dữ liệu phản hồi chậm.",
  RATE_LIMIT: "Nguồn dữ liệu đang giới hạn lượt tra cứu.",
  PROVIDER_AUTH: "Nguồn dữ liệu chưa cấp quyền truy cập.",
  PROVIDER_FAILURE: "Nguồn dữ liệu hiện bị gián đoạn.",
  INVALID_MODEL_OUTPUT: "Chưa xác minh được đề xuất từ AI.",
  TASK_FAILED: "Bước này chưa thể hoàn thành.",
  CALLBACK_FAILURE: "Kết nối tạo tour bị gián đoạn.",
  PROVIDER_PARTIAL: "Một số nguồn dữ liệu chưa trả kết quả.",
};
const active = (status: TourJob["status"]) =>
  status === "QUEUED" || status === "RUNNING";

function taskTitle(task: Task, job: TourJob) {
  if (task !== "planner" || !job.revision) return specialists[task].title;
  if (job.revision.service === "optimizer") return "Tối ưu ngân sách";
  if (job.revision.service)
    return "Cập nhật " + categoryNames[job.revision.service].toLowerCase();
  return "Tạo lại ngày " + job.revision.day;
}

export function AiTourProgress() {
  return (
    <TourLogin>
      <Progress />
    </TourLogin>
  );
}

function Progress() {
  const { jobId } = useParams();
  const [job, setJob] = useState<TourJob | null>(null);
  const [error, setError] = useState("");
  const [poll, setPoll] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!jobId) return;
    let valid = true;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const state = await tourApi.job(jobId, controller.signal);
        if (!valid) return;
        setError("");
        setJob(state);
        if (active(state.status)) timer = setTimeout(check, 2200);
      } catch (err) {
        if (!valid) return;
        setError(tourError(err));
        if (
          isAxiosError(err) &&
          (!err.response ||
            err.response.status >= 500 ||
            err.response.status === 429)
        )
          timer = setTimeout(check, 5500);
      }
    };
    void check();
    return () => {
      valid = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [jobId, poll]);

  const action = async (value: "retry" | "cancel") => {
    if (!jobId) return;
    setBusy(true);
    setError("");
    try {
      setJob(await tourApi.jobAction(jobId, value));
      setPoll((current) => current + 1);
    } catch (err) {
      setError(tourError(err));
    } finally {
      setBusy(false);
    }
  };

  const all = job
    ? (Object.keys(specialists) as Task[]).filter(
        (task) => job.tasks[task] && job.tasks[task] !== "SKIPPED",
      )
    : [];
  const settled = all.filter(
    (task) =>
      job && ["COMPLETED", "UNAVAILABLE", "FAILED"].includes(job.tasks[task]),
  ).length;
  const running =
    job?.stage &&
    job.stage in specialists &&
    job.tasks[job.stage as Task] === "RUNNING"
      ? (job.stage as Task)
      : null;

  return (
    <TourShell>
      <Link
        to="/ai-tours"
        className="text-sm font-medium text-slate-600 hover:underline"
      >
        ← AI Tour Builder
      </Link>
      <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-5">
          <section className={panel}>
            <p className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-700">
              <FontAwesomeIcon
                icon={faWandMagicSparkles}
                className="text-main"
              />{" "}
              Studio chuyến đi AI
            </p>
            <h1
              className="text-2xl font-bold tracking-tight sm:text-3xl"
              aria-live="polite"
            >
              {job ? jobLabels[job.status] : "Tiến trình tạo tour"}
            </h1>
            {!job && !error && (
              <p className="mt-3 text-sm text-slate-600" role="status">
                Đang tải tiến trình…
              </p>
            )}
            {job?.demo && (
              <p className="mt-3 rounded-xl bg-secondary/25 p-3 text-sm">
                Yêu cầu này dùng dữ liệu minh họa.
              </p>
            )}
            {job?.status === "PARTIALLY_COMPLETED" && (
              <p className="mt-3 text-sm text-slate-600">
                Bạn có thể xem lịch trình và những khoản đã xác minh. Các phần
                còn thiếu được đánh dấu bên dưới.
              </p>
            )}
            {job?.error && (
              <p
                className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-900"
                role="status"
              >
                {job.error}
              </p>
            )}
            {error && (
              <div
                className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-900"
                role="alert"
              >
                {error}{" "}
                <button
                  className="font-bold underline"
                  type="button"
                  onClick={() => setPoll((value) => value + 1)}
                >
                  Tải lại
                </button>
              </div>
            )}
            {job && all.length > 0 && (
              <div className="mt-5 space-y-2">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span className="font-medium">
                    {running
                      ? taskTitle(running, job)
                      : "Tiến trình theo tác vụ"}
                  </span>
                  <span className="tabular-nums text-slate-600">
                    {settled}/{all.length} bước đã xử lý
                  </span>
                </div>
                <progress
                  aria-label="Số bước đã xử lý"
                  value={settled}
                  max={all.length}
                  className="block h-2 w-full overflow-hidden rounded-full bg-slate-100 accent-main [&::-webkit-progress-bar]:bg-slate-100 [&::-webkit-progress-value]:bg-main [&::-moz-progress-bar]:bg-main"
                />
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              {job?.tourId && (
                <Link className={primary} to={"/ai-tours/" + job.tourId}>
                  Xem lịch trình
                </Link>
              )}
              {job?.canRetry && (
                <button
                  type="button"
                  disabled={busy}
                  className={primary}
                  onClick={() => void action("retry")}
                >
                  Thử lại
                </button>
              )}
              {job && active(job.status) && (
                <button
                  type="button"
                  disabled={busy}
                  className={secondary}
                  onClick={() => void action("cancel")}
                >
                  Hủy yêu cầu
                </button>
              )}
              <Link to="/my-ai-tours" className={secondary}>
                Tour của tôi
              </Link>
            </div>
          </section>
          {job &&
            groups.map((group) => (
              <section key={group.title} aria-label={group.title}>
                <h2 className="mb-2 text-sm font-bold text-slate-700">
                  {group.title}
                </h2>
                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {group.tasks
                    .filter((task) => job.tasks[task])
                    .map((task) => {
                      const status = job.tasks[task];
                      const report = job.progress?.reports[task];
                      return (
                        <li
                          key={task}
                          className={
                            "rounded-2xl border p-3.5 " +
                            (status === "RUNNING"
                              ? "border-main bg-main/5"
                              : "border-slate-200 bg-white")
                          }
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className={
                                "grid h-9 w-9 shrink-0 place-items-center rounded-xl " +
                                (status === "RUNNING" || status === "COMPLETED"
                                  ? "bg-main/15"
                                  : "bg-slate-100")
                              }
                            >
                              <FontAwesomeIcon icon={specialists[task].icon} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <h3 className="text-sm font-bold">
                                {taskTitle(task, job)}
                              </h3>
                              <p className="mt-0.5 text-xs text-slate-600">
                                {specialists[task].specialist}
                              </p>
                            </div>
                            <span
                              className={
                                "shrink-0 rounded-full px-2 py-1 text-[11px] font-medium " +
                                (status === "FAILED" || status === "UNAVAILABLE"
                                  ? "bg-secondary/30"
                                  : status === "RUNNING" ||
                                      status === "COMPLETED"
                                    ? "bg-main/15"
                                    : "bg-slate-100")
                              }
                            >
                              {taskLabels[status]}
                            </span>
                          </div>
                          {report?.code && (
                            <p className="mt-2 text-xs text-slate-600">
                              {messages[report.code]}
                            </p>
                          )}
                          {Boolean(report?.candidatesCount) && (
                            <p className="mt-2 text-xs text-slate-600">
                              Tìm được {report?.candidatesCount} lựa chọn
                            </p>
                          )}
                        </li>
                      );
                    })}
                </ul>
              </section>
            ))}
          {job?.progress?.quality &&
            (job.progress.quality.errors.length > 0 ||
              job.progress.quality.warnings.length > 0) && (
              <section className="rounded-2xl border border-secondary/50 bg-secondary/15 p-4">
                <h2 className="text-sm font-bold">Điều cần xem lại</h2>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {[
                    ...new Set([
                      ...job.progress.quality.errors,
                      ...job.progress.quality.warnings,
                    ]),
                  ].map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              </section>
            )}
          {Boolean(job?.progress?.advice?.length) && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-bold">Góp ý về trải nghiệm</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {job?.progress?.advice?.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
        {job && (
          <aside
            aria-label="Tóm tắt chuyến đi"
            className="row-start-2 overflow-hidden rounded-3xl border border-slate-200 bg-white lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1"
          >
            <img
              src={job.destinations[0]?.image || cover}
              alt=""
              className="aspect-[16/10] w-full object-cover"
            />
            <div className="space-y-3 p-5">
              <h2 className="text-xl font-bold">
                {job.destinations.map((item) => item.name).join(" · ") ||
                  "Chuyến đi của bạn"}
              </h2>
              <p className="text-sm text-slate-700">
                <FontAwesomeIcon
                  icon={faLocationDot}
                  className="mr-1 text-main"
                />{" "}
                Từ {job.request.departure}
              </p>
              <p className="text-sm text-slate-700">
                <FontAwesomeIcon
                  icon={faCalendarDays}
                  className="mr-1 text-main"
                />{" "}
                {shortDate(job.request.startDate)}
                {job.request.durationDays > 1
                  ? " – " + shortDate(job.request.endDate)
                  : ""}{" "}
                · {job.request.durationDays} ngày
              </p>
              <p className="text-sm text-slate-700">
                <FontAwesomeIcon
                  icon={faPeopleGroup}
                  className="mr-1 text-main"
                />{" "}
                {job.request.adults + job.request.children} khách
              </p>
              <p className="rounded-xl bg-main/10 p-3 text-sm">
                Ngân sách cả nhóm{" "}
                <strong className="block text-lg">
                  {money(job.request.totalBudget)}
                </strong>
              </p>
            </div>
          </aside>
        )}
      </div>
    </TourShell>
  );
}
