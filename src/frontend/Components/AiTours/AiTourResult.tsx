import { Fragment, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  faCalendarDays,
  faLocationDot,
  faPeopleGroup,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type {
  Candidate,
  PlanDay,
  RevisableService,
} from "../../../backend/src/modules/ai-tours/ai-tour.contract";
import {
  Field,
  TourLogin,
  TourShell,
  categoryNames,
  cover,
  inputClass,
  money,
  panel,
  primary,
  secondary,
  shortDate,
  shortTimestamp,
} from "./AiTourUi";
import { tourApi, tourError } from "./ai-tour-api";
import type { PersonalTour, TourEdit, TourListItem } from "./ai-tour-api";
import { AiTourQuote } from "./AiTourQuote";
import { AiTourGrounding } from "./AiTourGrounding";

const serviceCategories = ["flight", "hotel", "transport"] as const;
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });
const costStatus = {
  LIVE_QUOTE: "Giá từ nhà cung cấp",
  ESTIMATED: "Giá tham khảo",
  DEMO: "Giá mẫu",
};

export function AiTourResult() {
  return (
    <TourLogin>
      <Result />
    </TourLogin>
  );
}
export function MyAiTours() {
  return (
    <TourLogin>
      <TourList />
    </TourLogin>
  );
}

function Result() {
  const { tourId } = useParams();
  const navigate = useNavigate();
  const [tour, setTour] = useState<PersonalTour | null>(null);
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState<TourEdit>({ version: 0 });
  const [dayIndex, setDayIndex] = useState(0);
  const [revision, setRevision] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const keyRef = useRef<{ body: string; key: string } | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!tourId) return;
    let active = true;
    tourApi
      .tour(tourId)
      .then((data) => {
        if (active) {
          setTour(data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(tourError(err));
      });
    return () => {
      active = false;
    };
  }, [tourId, reload]);

  if (!tour)
    return (
      <TourShell>
        <div className={panel}>
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button
                className={secondary + " mt-3"}
                type="button"
                onClick={() => setReload((value) => value + 1)}
              >
                Tải lại
              </button>
            </>
          ) : (
            <p role="status">Đang tải lịch trình…</p>
          )}
        </div>
      </TourShell>
    );
  const { plan, request } = tour;
  const destinations = plan.destinations.map((item) => item.name).join(" · ");
  const editingDays = edit.days || plan.days;
  const displayed = plan.itinerary[dayIndex];
  const beginEdit = () => {
    setError("");
    setNotice("");
    setRevision(false);
    setEditing(true);
    setEdit({
      version: tour.version,
      title: plan.title,
      days: plan.days,
      selectedRefs: plan.selectedRefs,
      budgetAmount: request.budgetAmount,
      localTransport: request.localTransport,
    });
  };
  const updateDays = (activities: PlanDay["activities"]) =>
    setEdit((previous) => ({
      ...previous,
      days: editingDays.map((day, index) =>
        index === dayIndex ? { ...day, activities } : day,
      ),
    }));
  const save = async (changes: TourEdit) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await tourApi.edit(tour.id, changes);
      setTour(updated);
      setEditing(false);
      setNotice(
        updated.saved
          ? "Đã lưu tour trong tài khoản của bạn."
          : "Đã cập nhật lịch trình.",
      );
    } catch (err) {
      setError(tourError(err));
    } finally {
      setBusy(false);
    }
  };
  const regenerate = async (service?: RevisableService) => {
    if (!service && !instruction.trim()) {
      setError("Nhập điều bạn muốn thay đổi cho ngày này.");
      return;
    }
    setBusy(true);
    setError("");
    const body = service
      ? { version: tour.version, service }
      : { version: tour.version, day: dayIndex + 1, instruction };
    const fingerprint = JSON.stringify(body);
    try {
      if (!keyRef.current || keyRef.current.body !== fingerprint)
        keyRef.current = { body: fingerprint, key: crypto.randomUUID() };
      const job = await tourApi.regenerate(tour.id, body, keyRef.current.key);
      navigate("/ai-tours/jobs/" + job.id);
    } catch (err) {
      setError(tourError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TourShell>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/my-ai-tours" className="text-sm font-medium hover:underline">
          ← Tour của tôi
        </Link>
        <Link to="/ai-tours/new" className={secondary}>
          Lên lịch chuyến khác
        </Link>
      </div>
      <section className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white md:grid-cols-[minmax(0,1fr)_minmax(220px,0.6fr)]">
        <div className="p-6 sm:p-8">
          {plan.demo && (
            <p className="mb-3 w-fit rounded-full bg-secondary/35 px-3 py-1 text-sm font-bold">
              Dữ liệu minh họa
            </p>
          )}
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {plan.title}
          </h1>
          <div className="my-4 flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-slate-700">
            <span>
              <FontAwesomeIcon
                icon={faLocationDot}
                className="mr-1 text-main"
              />{" "}
              {destinations}
            </span>
            <span>
              <FontAwesomeIcon
                icon={faCalendarDays}
                className="mr-1 text-main"
              />{" "}
              {shortDate(request.startDate)} – {shortDate(request.endDate)} ·{" "}
              {request.durationDays} ngày · {request.durationDays - 1} đêm
            </span>
            <span>
              <FontAwesomeIcon
                icon={faPeopleGroup}
                className="mr-1 text-main"
              />{" "}
              {request.adults + request.children} khách
            </span>
          </div>
          <p className="mb-3 text-sm text-slate-600">Khởi hành từ {request.departure}</p>
          <p className="max-w-2xl text-sm leading-6 text-slate-600">
            {plan.summary}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {editing ? (
              <>
                <button
                  type="button"
                  className={primary}
                  disabled={busy}
                  onClick={() => void save(edit)}
                >
                  Lưu thay đổi
                </button>
                <button
                  type="button"
                  className={secondary}
                  onClick={() => setEditing(false)}
                  disabled={busy}
                >
                  Hủy sửa
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={primary}
                  disabled={busy || tour.saved}
                  onClick={() =>
                    void save({ version: tour.version, saved: true })
                  }
                >
                  {tour.saved ? "Đã lưu tour" : "Lưu tour"}
                </button>
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  onClick={beginEdit}
                >
                  Chỉnh sửa
                </button>
              </>
            )}
          </div>
          {notice && (
            <p role="status" className="mt-3 text-sm font-medium">
              {notice}
            </p>
          )}
        </div>
        <img
          src={plan.destinations[0]?.image || cover}
          alt=""
          className="h-48 w-full object-cover md:h-full"
        />
      </section>
      {error && (
        <div
          className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-900"
          role="alert"
        >
          {error}{" "}
          <button
            type="button"
            className="ml-1 font-bold underline"
            disabled={busy}
            onClick={() => {
              setEditing(false);
              setReload((value) => value + 1);
            }}
          >
            Xem bản mới nhất
          </button>
        </div>
      )}
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <div className="space-y-5">
          {editing && (
            <section className={panel + " grid gap-4 sm:grid-cols-2"}>
              <Field label="Tên tour">
                <input
                  className={inputClass}
                  value={edit.title}
                  maxLength={120}
                  onChange={(event) =>
                    setEdit({ ...edit, title: event.target.value })
                  }
                />
              </Field>
              <Field
                label="Ngân sách (VND)"
                hint={
                  request.budgetBasis === "PER_PERSON"
                    ? "Mức cho mỗi khách"
                    : "Mức tổng cho nhóm"
                }
              >
                <input
                  className={inputClass}
                  type="number"
                  min={1}
                  value={edit.budgetAmount}
                  onChange={(event) =>
                    setEdit({
                      ...edit,
                      budgetAmount: Number(event.target.value),
                    })
                  }
                />
              </Field>
              <Field label="Di chuyển tại điểm đến">
                <input
                  className={inputClass}
                  value={edit.localTransport}
                  maxLength={100}
                  onChange={(event) =>
                    setEdit({ ...edit, localTransport: event.target.value })
                  }
                />
              </Field>
            </section>
          )}
          <section className={panel} aria-labelledby="itinerary-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="itinerary-heading" className="text-xl font-bold">
                Lịch trình theo ngày
              </h2>
              {!editing && (
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  onClick={() => {
                    setRevision((value) => !value);
                    setError("");
                  }}
                >
                  Tạo lại ngày {dayIndex + 1}
                </button>
              )}
            </div>
            <nav
              className="my-5 flex flex-wrap gap-2"
              aria-label="Ngày trong chuyến đi"
            >
              {plan.itinerary.map((day, index) => (
                <button
                  key={day.date}
                  aria-pressed={index === dayIndex}
                  type="button"
                  onClick={() => {
                    setDayIndex(index);
                    setRevision(false);
                    setInstruction("");
                  }}
                  className={
                    "rounded-xl border px-3 py-2 text-sm font-bold focus-visible:outline-main " +
                    (index === dayIndex
                      ? "border-main bg-main/15"
                      : "border-slate-200")
                  }
                >
                  Ngày {index + 1}
                </button>
              ))}
            </nav>
            <h3 className="mb-4 text-sm font-bold text-slate-600">
              {shortDate(displayed.date)}
              {displayed.areas?.length ? " · " + displayed.areas.join(" · ") : ""}
            </h3>
            {revision && (
              <div className="mb-4 space-y-3 rounded-2xl bg-main/10 p-4">
                <Field label={"Bạn muốn đổi gì ở ngày " + (dayIndex + 1) + "?"}>
                  <textarea
                    className={inputClass}
                    rows={3}
                    maxLength={360}
                    value={instruction}
                    onChange={(event) => setInstruction(event.target.value)}
                  />
                </Field>
                <button
                  type="button"
                  className={primary}
                  disabled={busy}
                  onClick={() => void regenerate()}
                >
                  Gửi yêu cầu tạo lại
                </button>
              </div>
            )}
            {editing ? (
              <DayEditor
                activities={editingDays[dayIndex].activities}
                update={updateDays}
              />
            ) : displayed.activities.length ? (
              <ol className="ml-1 space-y-4 border-l-2 border-main/30 pl-5">
                {displayed.activities.map((item) => (
                  <li
                    key={item.id}
                    className="relative rounded-2xl bg-slate-50 p-4"
                  >
                    <div
                      aria-hidden
                      className="absolute -left-[27px] top-5 h-3 w-3 rounded-full bg-main"
                    />
                    <p className="text-xs font-bold text-slate-600">
                      {Number(item.start.split(":")[0]) < 11 ? "Sáng" : Number(item.start.split(":")[0]) < 14 ? "Trưa" : Number(item.start.split(":")[0]) < 18 ? "Chiều" : "Tối"}
                      {" · "}{item.start} – {item.end} · {item.durationMinutes} phút
                    </p>
                    <h4 className="mt-1 font-bold">{item.title}</h4>
                    {item.description && (
                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        {item.description}
                      </p>
                    )}
                    {item.source && <SourceLine candidate={item.source} date={displayed.date} />}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-slate-600">
                Ngày này chưa có hoạt động.
              </p>
            )}
            {!editing && plan.routeChecks?.some(route => route.date === displayed.date) && (
              <section className="mt-5 border-t border-slate-100 pt-4" aria-label="Chặng đi trong ngày">
                <h3 className="text-sm font-bold">Chặng đi đã đối chiếu Google Routes</h3>
                <ul className="mt-2 space-y-2 text-sm">
                  {plan.routeChecks.filter(route => route.date === displayed.date).map((route, index) =>
                    <li key={index} className={route.travelMinutes > route.gapMinutes ? "text-red-800" : "text-slate-700"}>
                      {route.from} → {route.to} · {route.distanceKm.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km · khoảng {route.travelMinutes} phút
                    </li>)}
                </ul>
              </section>
            )}
            {!editing &&
              displayed.activities.some(
                (activity) => activity.source?.coordinates,
              ) && (
                <section
                  className="mt-5 border-t border-slate-100 pt-4"
                  aria-label="Địa điểm trên bản đồ"
                >
                  <h3 className="text-sm font-bold">Địa điểm trên bản đồ</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {displayed.activities.flatMap((activity) => {
                      const point = activity.source?.coordinates;
                      return point
                        ? [
                            <li key={activity.id}>
                              <a
                                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm underline"
                                href={
                                  "https://www.google.com/maps/search/?api=1&query=" +
                                  point.lat +
                                  "," +
                                  point.lng
                                }
                                target="_blank"
                                rel="noreferrer"
                              >
                                {activity.title}
                              </a>
                            </li>,
                          ]
                        : [];
                    })}
                  </ul>
                </section>
              )}
          </section>
          <section className={panel}>
            <h2 className="mb-4 text-xl font-bold">Phương tiện và lưu trú</h2>
            <div className="space-y-3">
              {serviceCategories.map((category) => {
                const candidate = plan.selectedServices.find(
                  (item) => item.task === category,
                );
                const alternatives = plan.sources.filter(
                  (item) => item.task === category,
                );
                const otherOffers = alternatives.filter(
                  (item) => item.ref !== candidate?.ref,
                );
                const valid =
                  category === "hotel"
                    ? request.lodging
                    : category !== "flight" ||
                      ["AIR", "AUTO"].includes(request.transport);
                return (
                  <article
                    key={category}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold">
                        {categoryNames[category]}
                      </h3>
                      {!editing && valid && (
                        <button
                          type="button"
                          disabled={busy}
                          className="text-sm font-medium underline disabled:opacity-50"
                          onClick={() => void regenerate(category)}
                        >
                          Tìm phương án mới
                        </button>
                      )}
                    </div>
                    {editing && alternatives.length ? (
                      <select
                        className={inputClass}
                        aria-label={categoryNames[category]}
                        value={
                          alternatives.find((item) =>
                            edit.selectedRefs?.includes(item.ref),
                          )?.ref || ""
                        }
                        onChange={(event) =>
                          setEdit({
                            ...edit,
                            selectedRefs: [
                              ...(edit.selectedRefs || []).filter(
                                (ref) =>
                                  !alternatives.some(
                                    (item) => item.ref === ref,
                                  ),
                              ),
                              ...(event.target.value
                                ? [event.target.value]
                                : []),
                            ],
                          })
                        }
                      >
                        <option value="">Chưa chọn phương án</option>
                        {alternatives.map((item) => (
                          <option value={item.ref} key={item.ref}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    ) : candidate ? (
                      <>
                        <p className="mt-1 font-medium">{candidate.name}</p>
                        <p className="text-sm text-slate-600">
                          {candidate.detail}
                        </p>
                        {candidate.start && candidate.end && (
                          <p className="my-1 text-sm">
                            Chặng đi: {candidate.start} → {candidate.end}
                          </p>
                        )}
                        {candidate.flight && [
                          { label: "Chuyến đi", legs: candidate.flight.segments },
                          { label: "Chuyến về", legs: candidate.flight.returnSegments },
                        ].map(({ label, legs }) => legs?.length ? (
                          <div key={label} className="mt-2 text-sm text-slate-600">
                            <p className="font-semibold">{label}</p>
                            <ul className="space-y-1">
                              {legs.map((leg, index) => <li key={index}>
                                {leg.number} · {leg.from} → {leg.to} · {leg.departure} – {leg.arrival}
                              </li>)}
                            </ul>
                          </div>
                        ) : null)}
                        {candidate.stay && (
                          <p className="mt-2 text-sm text-slate-600">
                            {candidate.stay.rooms} phòng · {candidate.stay.nights} đêm · {shortDate(candidate.stay.checkIn)} – {shortDate(candidate.stay.checkOut)}
                            {candidate.stay.nightly ? " · " + money(candidate.stay.nightly) + "/đêm từ nguồn" : ""}
                          </p>
                        )}
                        <SourceLine candidate={candidate} />
                      </>
                    ) : (
                      <p className="mt-1 text-sm text-slate-600">
                        {valid
                          ? alternatives.length
                            ? "Bạn có thể chọn một phương án bên dưới khi chỉnh sửa lịch trình."
                            : "Chưa có kết quả từ nhà cung cấp cho lựa chọn này."
                          : "Đã bỏ qua theo yêu cầu chuyến đi."}
                      </p>
                    )}
                    {!editing &&
                      valid &&
                      !plan.demo &&
                      otherOffers.length > 0 && (
                        <details
                          open={!candidate}
                          className="mt-3 border-t border-slate-100 pt-2"
                        >
                          <summary className="cursor-pointer text-sm font-medium">
                            Phương án từ nhà cung cấp
                          </summary>
                          <ul className="mt-2 space-y-3">
                            {otherOffers.map((item) => (
                              <li key={item.ref}>
                                <p className="text-sm font-medium">
                                  {item.name}
                                </p>
                                <SourceLine candidate={item} />
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
        <Budget
          tour={tour}
          onOptimize={
            !editing &&
            !plan.demo &&
            plan.budget.remaining < 0 &&
            plan.selectedRefs.length
              ? () => void regenerate("optimizer")
              : undefined
          }
          busy={busy}
        />
      </div>
      {!editing && !plan.demo && (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
          <AiTourQuote key={tour.id} tour={tour} />
          <AiTourGrounding key={tour.id} tourId={tour.id} />
        </div>
      )}
    </TourShell>
  );
}

function SourceLine({ candidate, date }: { candidate: Candidate; date?: string }) {
  const hours = date && candidate.openingHours?.[weekday.format(new Date(date)).toLowerCase()];
  const amount =
    candidate.cost &&
    [candidate.expiresAt, candidate.refreshAfter].every(
      (time) => !time || Date.parse(time) > Date.now(),
    )
      ? candidate.cost
      : undefined;
  return (
    <div className="mt-2 text-xs leading-5 text-slate-600">
      <p>
        {candidate.address ? candidate.address + " · " : ""}
        {candidate.url?.startsWith("/trip/") ? (
          <Link to={candidate.url} className="underline">
            {candidate.source}
          </Link>
        ) : (
          candidate.source
        )}{" "}
        · {shortTimestamp(candidate.retrievedAt)}
      </p>
      {hours && <p>Giờ hoạt động tham khảo · {hours}</p>}
      {amount ? (
        <p>
          {costStatus[amount.status]} {money(amount.unit)}
          {amount.basis === "PER_PERSON" ? " mỗi khách" : ""}
          {amount.fees === "INCLUDED" && " · Đã gồm thuế và phí"}
          {amount.fees === "UNKNOWN" && " · Cần xác nhận thuế và phí"}
        </p>
      ) : (
        <p>Chưa có giá xác minh</p>
      )}
      {candidate.source !== "Demo" && candidate.url?.startsWith("https://") && (
        <a
          href={candidate.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex font-medium text-slate-900 underline"
        >
          {candidate.task === "hotel"
            ? "Xem trang khách sạn"
            : candidate.task === "flight"
              ? "Kiểm tra trên Google Flights"
              : candidate.task === "transport" ? "Xem tuyến đường" : "Xem website địa điểm"}
        </a>
      )}
    </div>
  );
}

function Budget({
  tour,
  onOptimize,
  busy,
}: {
  tour: PersonalTour;
  onOptimize?: () => void;
  busy: boolean;
}) {
  const { budget, costItems, warnings } = tour.plan;
  return (
    <section className={panel} aria-labelledby="budget-heading">
      <h2 id="budget-heading" className="text-xl font-bold">
        Ngân sách
      </h2>
      {onOptimize && (
        <button
          type="button"
          className={secondary + " mt-3"}
          disabled={busy}
          onClick={onOptimize}
        >
          Tối ưu lại ngân sách
        </button>
      )}
      <dl className="my-4 grid grid-cols-2 gap-3 rounded-xl bg-main/10 p-4 text-sm">
        <dt>Ngân sách nhóm</dt>
        <dd className="text-right font-bold">{money(budget.total)}</dd>
        <dt>Chi phí đã có</dt>
        <dd className="text-right font-bold">
          {costItems.some((item) => item.included)
            ? money(budget.knownTotal)
            : "Chưa có giá"}
        </dd>
        <dt>Chênh lệch theo giá đã có</dt>
        <dd
          className={
            "text-right font-bold " +
            (budget.remaining < 0 ? "text-red-700" : "")
          }
        >
          {costItems.some((item) => item.included)
            ? money(budget.remaining)
            : "Chưa đủ dữ liệu"}
        </dd>
      </dl>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-3 text-sm">
        {(Object.keys(categoryNames) as Array<keyof typeof categoryNames>).map(
          (key) => {
            const items = costItems.filter(
              (item) => item.category === key && item.included,
            );
            return (
              <Fragment key={key}>
                <dt>{categoryNames[key]}</dt>
                <dd className="text-right text-slate-600">
                  {budget.excluded.includes(key)
                    ? "Ngoài ngân sách"
                    : budget.missing.includes(key)
                      ? "Chưa có giá"
                      : items.length
                        ? money(
                            items.reduce(
                              (total, item) => total + item.total,
                              0,
                            ),
                          )
                        : "Đã bỏ qua"}
                </dd>
              </Fragment>
            );
          },
        )}
      </dl>
      {warnings.length > 0 && (
        <ul className="mt-5 list-disc space-y-2 rounded-xl bg-secondary/20 p-4 pl-7 text-sm leading-5">
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DayEditor({
  activities,
  update,
}: {
  activities: PlanDay["activities"];
  update: (next: PlanDay["activities"]) => void;
}) {
  const change = (
    index: number,
    values: Partial<PlanDay["activities"][number]>,
  ) =>
    update(
      activities.map((current, i) =>
        i === index ? { ...current, ...values } : current,
      ),
    );
  const shiftTimes = (index: number, next: number) => {
    const a = activities[index];
    const b = activities[next];
    update(
      activities.map((item, i) =>
        i === index
          ? { ...b, start: a.start, end: a.end }
          : i === next
            ? { ...a, start: b.start, end: b.end }
            : item,
      ),
    );
  };
  return (
    <div className="space-y-3">
      {activities.map((activity, index) => (
        <div
          key={index}
          className="space-y-3 rounded-xl border border-slate-200 p-3"
        >
          <Field label={"Hoạt động " + (index + 1)}>
            <input
              className={inputClass}
              maxLength={120}
              value={activity.title}
              onChange={(event) =>
                change(index, { title: event.target.value, ref: null })
              }
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bắt đầu">
              <input
                type="time"
                className={inputClass}
                value={activity.start}
                onChange={(event) =>
                  change(index, { start: event.target.value })
                }
              />
            </Field>
            <Field label="Kết thúc">
              <input
                type="time"
                className={inputClass}
                value={activity.end}
                onChange={(event) => change(index, { end: event.target.value })}
              />
            </Field>
          </div>
          <Field label="Ghi chú">
            <input
              className={inputClass}
              maxLength={400}
              value={activity.description}
              onChange={(event) =>
                change(index, { description: event.target.value })
              }
            />
          </Field>
          <div className="flex flex-wrap gap-3 text-sm">
            <button
              type="button"
              className="underline disabled:text-slate-400"
              disabled={index === 0}
              onClick={() => shiftTimes(index, index - 1)}
            >
              Lên trước
            </button>
            <button
              type="button"
              className="underline disabled:text-slate-400"
              disabled={index === activities.length - 1}
              onClick={() => shiftTimes(index, index + 1)}
            >
              Xuống sau
            </button>
            <button
              type="button"
              className="text-red-700 underline"
              onClick={() => update(activities.filter((_, i) => i !== index))}
            >
              Xóa hoạt động
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className={secondary}
        disabled={activities.length >= 12}
        onClick={() =>
          update([
            ...activities,
            {
              title: "",
              start: "15:00",
              end: "16:00",
              ref: null,
              description: "",
            },
          ])
        }
      >
        Thêm hoạt động
      </button>
    </div>
  );
}

function TourList() {
  const [tours, setTours] = useState<TourListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState("");
  const [poll, setPoll] = useState(0);
  useEffect(() => {
    let active = true;
    tourApi
      .list()
      .then((items) => {
        if (active) {
          setTours(items);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(tourError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [poll]);
  const remove = async (id: string) => {
    setBusy(id);
    setError("");
    try {
      await tourApi.remove(id);
      setTours((items) => items.filter((item) => item.id !== id));
      setConfirm("");
    } catch (err) {
      setError(tourError(err));
    } finally {
      setBusy("");
    }
  };
  return (
    <TourShell>
      <nav
        className="mb-5 flex flex-wrap gap-3 text-sm font-medium text-slate-600"
        aria-label="Tài khoản"
      >
        <Link className="hover:underline" to="/my-account">
          Thông tin cá nhân
        </Link>
        <Link className="hover:underline" to="/my-bookings">
          Chuyến đi của tôi
        </Link>
        <span className="font-bold text-slate-950" aria-current="page">
          Tour AI của tôi
        </span>
      </nav>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Tour AI của tôi</h1>
        <Link to="/ai-tours/new" className={primary}>
          Tạo tour mới
        </Link>
      </div>
      {loading && <p role="status">Đang tải tour…</p>}
      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm" role="alert">
          {error}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => setPoll((value) => value + 1)}
          >
            Tải lại
          </button>
        </p>
      )}
      {!loading && !error && !tours.length && (
        <div className={panel}>
          <p>
            Bạn chưa có tour AI. Tạo chuyến đi đầu tiên để lưu và chỉnh sửa sau.
          </p>
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {tours.map((tour) => (
          <article
            key={tour.id}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
          >
            <img
              className="h-36 w-full object-cover"
              src={tour.destinations[0]?.image || cover}
              alt=""
              loading="lazy"
            />
            <div className="p-4">
              <p className="text-xs text-slate-600">
                {tour.demo ? "Minh họa · " : ""}
                {tour.saved ? "Đã lưu" : "Bản nháp"}
              </p>
              <h2 className="mt-1 text-lg font-bold">{tour.title}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {tour.destinations.map((place) => place.name).join(", ")} ·{" "}
                {tour.days} ngày · {tour.guests} khách
              </p>
              <p className="mt-1 text-sm">
                {tour.budget.pricedCount
                  ? "Chi phí đã có " + money(tour.budget.knownTotal)
                  : "Chưa có chi phí xác minh"}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Tạo {shortDate(tour.createdAt)} · Cập nhật{" "}
                {shortDate(tour.updatedAt)}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to={"/ai-tours/" + tour.id} className={secondary}>
                  Mở lịch trình
                </Link>
                {confirm === tour.id ? (
                  <>
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      className={secondary + " text-red-700"}
                      onClick={() => void remove(tour.id)}
                    >
                      Xác nhận xóa tour
                    </button>
                    <button
                      className={secondary}
                      type="button"
                      onClick={() => setConfirm("")}
                    >
                      Giữ tour
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="rounded px-2 text-sm text-red-700 underline"
                    onClick={() => setConfirm(tour.id)}
                  >
                    Xóa
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </TourShell>
  );
}
