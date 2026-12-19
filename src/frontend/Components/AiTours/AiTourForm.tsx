import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { DayPicker } from "react-day-picker";
import { vi } from "date-fns/locale";
import "react-day-picker/style.css";
import {
  DestinationCards,
  GuestCounter,
  StyleCards,
  TripSummary,
  vehicle,
} from "./AiTourFormParts";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import Banner from "../All/Banner";
import {
  Field,
  TourShell,
  categoryNames,
  cover,
  inputClass,
  money,
  panel,
  primary,
  secondary,
  shortDate,
  useDestinations,
} from "./AiTourUi";
import { tourApi, tourError } from "./ai-tour-api";
import type { TourConfig, TourForm } from "./ai-tour-api";

const storageKey = "tripheaven.ai-tour-draft.v2";
const previousStorageKey = "tripheaven.ai-tour-draft.v1";
const steps = [
  {
    name: "Điểm đến",
    heading: "Bạn muốn đi đâu?",
    help: "Chọn một hoặc vài điểm đến trong danh mục, hoặc để TripHeaven gợi ý sau khi biết bạn thích gì.",
  },
  {
    name: "Thời gian",
    heading: "Khi nào bạn lên đường?",
    help: "Chọn ngày đi, ngày về và những người đi cùng.",
  },
  {
    name: "Phong cách",
    heading: "Bạn muốn trải nghiệm gì?",
    help: "Chọn những điều khiến chuyến đi đáng nhớ với bạn.",
  },
  {
    name: "Ngân sách",
    heading: "Ngân sách và dịch vụ",
    help: "Đặt mức chi và chọn cách du lịch phù hợp với nhóm.",
  },
  {
    name: "Xem lại",
    heading: "Xem lại chuyến đi",
    help: "Chỉnh sửa bất kỳ mục nào trước khi yêu cầu AI lên lịch trình.",
  },
];
const reviewStep = steps.length - 1;
const groups = {
  FAMILY: "Gia đình",
  FRIENDS: "Bạn bè",
  COUPLE: "Cặp đôi",
  SOLO: "Một mình",
  GROUP: "Đoàn khách",
};
const pace = {
  RELAXED: "Thư thả",
  BALANCED: "Cân bằng",
  EXPLORATION: "Khám phá nhiều",
};
const defaults: TourForm = {
  departure: "",
  departureAirport: "",
  arrivalAirport: "",
  destinationIds: [],
  suggestDestination: false,
  startDate: "",
  endDate: "",
  adults: 2,
  children: 0,
  childAges: [],
  group: "FRIENDS",
  transport: "AUTO",
  localTransport: "",
  budgetAmount: 0,
  budgetBasis: "TOTAL_GROUP",
  currency: "VND",
  includedCosts: ["hotel", "food", "transport", "activity"],
  flexibleBudget: false,
  lodging: true,
  lodgingType: "",
  hotelClass: "",
  rooms: 1,
  guestsPerRoom: 2,
  hotelArea: "",
  amenities: [],
  pace: "BALANCED",
  preferences: [],
  requiredPlaces: [],
  excludedPlaces: [],
  dietary: "",
  mobility: "",
  notes: "",
};
const fallbackLimits = { maxDays: 10, maxGuests: 12, maxDestinations: 3 };
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(),
  );
const duration = (form: TourForm) =>
  form.startDate && form.endDate
    ? Math.round(
        (Date.parse(form.endDate) - Date.parse(form.startDate)) / 86_400_000,
      ) + 1
    : 0;
const toggle = <T,>(values: T[], item: T) =>
  values.includes(item)
    ? values.filter((value) => value !== item)
    : [...values, item];

function readDraft(): { form: TourForm; step: number; reached: number } {
  try {
    const current = sessionStorage.getItem(storageKey);
    const saved = JSON.parse(
      current || sessionStorage.getItem(previousStorageKey) || "null",
    );
    if (saved?.form && Number.isInteger(saved.step)) {
      const step = current
        ? saved.step
        : ([0, 1, 3, 3, 3, 2, 4][saved.step] ?? 0);
      if (step >= 0 && step <= reviewStep) {
        const reached = Number.isInteger(saved.reached)
          ? Math.min(reviewStep, Math.max(step, saved.reached))
          : step;
        return {
          form: {
            ...defaults,
            ...saved.form,
            notes: "",
            dietary: "",
            mobility: "",
          },
          step,
          reached,
        };
      }
    }
  } catch {
    /* Browser storage is optional. */
  }
  return { form: defaults, step: 0, reached: 0 };
}

const dateInput = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

function validate(
  step: number,
  form: TourForm,
  limits: typeof fallbackLimits,
): string {
  const travelers = form.adults + form.children;
  const days = duration(form);
  if (step === 0) {
    if (!form.departure.trim()) return "Vui lòng nhập điểm khởi hành.";
    if (!form.destinationIds.length && !form.suggestDestination)
      return "Chọn ít nhất một điểm đến hoặc để AI gợi ý.";
    if (form.destinationIds.length > limits.maxDestinations)
      return "Chọn tối đa " + limits.maxDestinations + " điểm đến.";
  }
  if (step === 1) {
    if (
      !form.startDate ||
      !form.endDate ||
      form.startDate < today() ||
      !days ||
      days < 1 ||
      days > limits.maxDays
    )
      return (
        "Chọn ngày đi từ hôm nay và ngày về trong vòng " +
        limits.maxDays +
        " ngày."
      );
    if (
      !Number.isInteger(form.adults) ||
      !Number.isInteger(form.children) ||
      form.adults < 1 ||
      form.children < 0 ||
      travelers > limits.maxGuests
    )
      return (
        "Chuyến đi cần ít nhất một người lớn và tối đa " +
        limits.maxGuests +
        " khách."
      );
    if (
      (form.group === "SOLO" && travelers !== 1) ||
      (form.group === "COUPLE" && travelers !== 2)
    )
      return "Số khách chưa phù hợp với loại nhóm.";
    if (
      form.childAges.length &&
      (form.childAges.length !== form.children ||
        form.childAges.some(
          (age) => !Number.isInteger(age) || age < 0 || age > 17,
        ))
    )
      return "Nhập tuổi hợp lệ cho tất cả trẻ em.";
  }
  if (step === 3 && ["AIR", "AUTO"].includes(form.transport)) {
    const codes = [form.departureAirport, form.arrivalAirport].filter(Boolean);
    if (
      codes.some((code) => !/^[A-Z]{3}$/i.test(code)) ||
      (codes.length === 2 && codes[0].toUpperCase() === codes[1].toUpperCase())
    )
      return "Nhập mã sân bay khác nhau, mỗi mã gồm 3 chữ cái.";
  }
  if (
    step === 3 &&
    (!Number.isInteger(form.budgetAmount) ||
      form.budgetAmount <= 0 ||
      form.budgetAmount > 1_000_000_000)
  )
    return "Nhập ngân sách từ 1 đồng đến 1 tỷ đồng.";
  if (
    step === 3 &&
    days > 1 &&
    form.lodging &&
    (form.rooms < 1 ||
      form.rooms > travelers ||
      form.guestsPerRoom < 1 ||
      form.guestsPerRoom > limits.maxGuests ||
      form.rooms * form.guestsPerRoom < travelers)
  )
    return "Số phòng hoặc số chỗ mỗi phòng chưa đủ cho nhóm.";
  if (
    step === 2 &&
    form.requiredPlaces.some((place) =>
      form.excludedPlaces.some(
        (other) => other.toLowerCase() === place.toLowerCase(),
      ),
    )
  )
    return "Một địa điểm đang xuất hiện trong cả hai danh sách.";
  return "";
}

function Pick({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={
        "rounded-full border px-3 py-2 text-sm font-medium transition focus-visible:outline-main " +
        (active
          ? "border-main bg-main/15"
          : "border-slate-200 bg-white hover:border-main")
      }
    >
      {children}
    </button>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

export function AiTourForm() {
  const { user } = useAuth();
  const {
    items,
    error: catalogError,
    loading: catalogLoading,
    reload,
  } = useDestinations();
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState<TourForm>(() => {
    const stored = readDraft().form;
    const destination = Number(search.get("destination"));
    return Number.isInteger(destination) && destination > 0
      ? { ...stored, destinationIds: [destination], suggestDestination: false }
      : stored;
  });
  const [step, setStep] = useState(() =>
    search.has("destination") ? 0 : readDraft().step,
  );
  const [reached, setReached] = useState(() =>
    search.has("destination") ? 0 : readDraft().reached,
  );
  const [config, setConfig] = useState<TourConfig | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const sending = useRef(false);
  const hasChangedStep = useRef(false);
  const keyRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const limits = config || fallbackLimits;
  const days = duration(form);
  const selected = items.filter((item) =>
    form.destinationIds.includes(item.destination_id),
  );
  const travelers = form.adults + form.children;
  const groupBudget =
    form.budgetBasis === "PER_PERSON"
      ? form.budgetAmount * travelers
      : form.budgetAmount;
  const hasLodging = days > 1 && form.lodging;
  const liveSources =
    config?.configured && !config.demo ? config.sources : undefined;
  const unavailableSources = [
    liveSources?.serpApi === false &&
      (["AIR", "AUTO"].includes(form.transport) || hasLodging) &&
      "Nguồn tìm chuyến bay và giá khách sạn chưa được cấu hình.",
    liveSources?.googleRoutes === false &&
      form.transport === "CAR" &&
      "Nguồn tra tuyến đường ô tô chưa được cấu hình.",
    liveSources &&
      ["BUS", "TRAIN"].includes(form.transport) &&
      "TripHeaven hiện chưa có nguồn giá vé xe khách hoặc tàu hỏa.",
  ].filter((message): message is string => typeof message === "string");
  const costOptions = (
    Object.keys(categoryNames) as Array<keyof typeof categoryNames>
  ).filter(
    (item) =>
      (item !== "flight" || ["AUTO", "AIR"].includes(form.transport)) &&
      (item !== "hotel" || hasLodging),
  );
  const includedCosts = form.includedCosts.filter((cost) =>
    costOptions.includes(cost),
  );

  useEffect(() => {
    if (!search.has("destination")) return;
    const remaining = new URLSearchParams(search);
    remaining.delete("destination");
    setSearch(remaining, { replace: true });
  }, [search, setSearch]);

  useEffect(() => {
    let active = true;
    tourApi
      .config()
      .then((data) => {
        if (active) setConfig(data);
      })
      .catch(() => {
        if (active) setConfig(null);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          form: { ...form, notes: "", dietary: "", mobility: "" },
          step,
          reached,
        }),
      );
    } catch {
      /* Browser storage is optional. */
    }
    try {
      sessionStorage.removeItem(previousStorageKey);
    } catch {
      /* Browser storage is optional. */
    }
  }, [form, step, reached]);
  useEffect(() => {
    if (hasChangedStep.current) heading.current?.focus();
    hasChangedStep.current = true;
  }, [step]);

  const update = <K extends keyof TourForm>(key: K, value: TourForm[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));
  const editStep = (value: number) => {
    setError("");
    setStep(value);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    setError("");
    if (step < reviewStep) {
      const message = validate(step, form, limits);
      if (message) {
        setError(message);
        return;
      }
      setReached((current) => Math.max(current, step + 1));
      editStep(step + 1);
      return;
    }
    for (let index = 0; index < reviewStep; index++) {
      const message = validate(index, form, limits);
      if (message) {
        setStep(index);
        setError(message);
        return;
      }
    }
    if (!user) {
      setError("Đăng nhập để gửi yêu cầu tạo tour.");
      return;
    }
    sending.current = true;
    setBusy(true);
    const data = { ...form, lodging: hasLodging, includedCosts };
    const fingerprint = JSON.stringify(data);
    try {
      if (!keyRef.current || keyRef.current.fingerprint !== fingerprint)
        keyRef.current = { fingerprint, key: crypto.randomUUID() };
      const job = await tourApi.generate(data, keyRef.current.key);
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        /* Browser storage is optional. */
      }
      navigate("/ai-tours/jobs/" + job.id);
    } catch (err) {
      setError(tourError(err));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <TourShell
      banner={
        <Banner
          text1="Thiết kế chuyến đi"
          text2="Tạo tour với AI"
          text3="Trang chủ"
          link1="/"
          link2="/ai-tours"
        />
      }
    >
      <div className="mb-4 flex justify-end">
        <Link to="/my-ai-tours" className={secondary}>
          Tour của tôi
        </Link>
      </div>
      {config?.demo && (
        <p className="mb-4 rounded-xl bg-secondary/25 p-3 text-sm">
          Chế độ minh họa đang bật. Giá mẫu chỉ dùng để thử tính năng.
        </p>
      )}
      {config && !config.configured && (
        <p className="mb-4 rounded-xl bg-secondary/25 p-3 text-sm">
          Hệ thống tạo tour chưa kết nối n8n. Bạn vẫn có thể chuẩn bị thông tin
          chuyến đi.
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[12rem_minmax(0,1fr)] xl:grid-cols-[12rem_minmax(0,1fr)_17rem]">
        <nav
          aria-label="Các bước tạo tour"
          className="rounded-2xl border border-slate-200 bg-white p-2 lg:sticky lg:top-4 lg:p-3"
        >
          <ol className="grid grid-cols-5 gap-1 lg:grid-cols-1 lg:gap-2">
            {steps.map(({ name }, index) => {
              const active = index === step;
              const validation = validate(index, form, limits);
              const complete = index < reached && !validation;
              const needsAttention =
                Boolean(validation) &&
                (index < reached || (active && error === validation));
              return (
                <li key={name} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => editStep(index)}
                    disabled={index > reached || busy}
                    aria-current={active ? "step" : undefined}
                    aria-label={`Bước ${index + 1}, ${name}${complete ? ", đã hoàn thành" : needsAttention ? ", cần kiểm tra" : ""}`}
                    className={
                      "flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-xl p-1 text-center text-[10px] font-semibold leading-tight focus-visible:outline-main disabled:opacity-55 sm:text-xs lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-2 lg:text-left lg:text-sm " +
                      (needsAttention
                        ? "bg-red-50 text-red-800"
                        : active
                          ? "bg-main/15 text-slate-950"
                          : "text-slate-600 enabled:hover:bg-slate-100")
                    }
                  >
                    <span
                      className={
                        "grid h-7 w-7 shrink-0 place-items-center rounded-full " +
                        (needsAttention
                          ? "bg-red-100"
                          : active
                            ? "bg-main text-slate-950"
                            : complete
                              ? "bg-main/20 text-slate-950"
                              : "bg-slate-100")
                      }
                      aria-hidden
                    >
                      {needsAttention
                        ? "!"
                        : complete && !active
                          ? "✓"
                          : index + 1}
                    </span>
                    {name}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <details className="rounded-2xl border border-slate-200 bg-white xl:hidden lg:col-start-2 lg:row-start-1">
          <summary className="cursor-pointer px-4 py-3.5 text-sm font-bold focus-visible:outline-main">
            Tóm tắt chuyến đi{groupBudget > 0 ? " · " + money(groupBudget) : ""}
          </summary>
          <TripSummary
            form={form}
            selected={selected}
            days={days}
            budget={groupBudget}
            compact
          />
        </details>
        <form
          onSubmit={submit}
          className={panel + " min-w-0 lg:col-start-2 xl:row-start-1"}
          noValidate
        >
          <div className="mb-6 border-b border-slate-100 pb-5">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              {steps[step].name} · Bước {step + 1}/{steps.length}
            </p>
            <h2
              tabIndex={-1}
              ref={heading}
              className="text-2xl font-bold tracking-tight outline-none sm:text-3xl"
            >
              {steps[step].heading}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {steps[step].help}
            </p>
          </div>
          {step >= 3 && unavailableSources.length > 0 && (
            <ul className="mb-4 list-disc space-y-1 rounded-xl bg-secondary/25 py-3 pl-8 pr-4 text-sm">
              {unavailableSources.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
          {step === 0 && (
            <div className="space-y-4">
              <Field label="Bạn khởi hành từ đâu?">
                <input
                  className={inputClass}
                  value={form.departure}
                  maxLength={100}
                  placeholder="Tỉnh hoặc thành phố"
                  onChange={(event) => update("departure", event.target.value)}
                />
              </Field>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">
                  Điểm đến từ danh mục TripHeaven
                </legend>
                {catalogLoading && <p role="status">Đang tải điểm đến…</p>}
                {catalogError && (
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                    <span role="alert">{catalogError}</span>
                    <button
                      type="button"
                      onClick={reload}
                      className={secondary}
                    >
                      Tải lại
                    </button>
                  </div>
                )}
                {!catalogLoading && !catalogError && (
                  <DestinationCards
                    items={items}
                    selected={form.destinationIds}
                    onSelect={(id) => {
                      if (
                        !form.destinationIds.includes(id) &&
                        form.destinationIds.length >= limits.maxDestinations
                      ) {
                        setError(
                          "Chọn tối đa " +
                            limits.maxDestinations +
                            " điểm đến.",
                        );
                        return;
                      }
                      setError("");
                      setForm((current) => ({
                        ...current,
                        destinationIds: toggle(current.destinationIds, id),
                        suggestDestination: false,
                      }));
                    }}
                  />
                )}
              </fieldset>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  className="accent-main"
                  checked={form.suggestDestination}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      suggestDestination: event.target.checked,
                      destinationIds: event.target.checked
                        ? []
                        : form.destinationIds,
                    })
                  }
                />{" "}
                Để AI gợi ý một điểm đến từ danh mục
              </label>
            </div>
          )}
          {step === 1 && (
            <div className="space-y-4">
              <Rows>
                <Field label="Ngày khởi hành">
                  <input
                    className={inputClass}
                    type="date"
                    min={today()}
                    value={form.startDate}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        startDate: event.target.value,
                        endDate:
                          form.endDate < event.target.value
                            ? event.target.value
                            : form.endDate,
                      })
                    }
                  />
                </Field>
                <Field label="Ngày kết thúc">
                  <input
                    className={inputClass}
                    type="date"
                    min={form.startDate || today()}
                    value={form.endDate}
                    onChange={(event) => update("endDate", event.target.value)}
                  />
                </Field>
                <GuestCounter
                  label="Người lớn"
                  value={form.adults}
                  min={1}
                  max={Math.max(1, limits.maxGuests - form.children)}
                  onChange={(value) => update("adults", value)}
                />
                <GuestCounter
                  label="Trẻ em"
                  value={form.children}
                  min={0}
                  max={Math.max(0, limits.maxGuests - form.adults)}
                  onChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      children: value,
                      childAges: current.childAges.slice(0, value),
                    }))
                  }
                />
                <Field label="Nhóm khách">
                  <select
                    className={inputClass}
                    value={form.group}
                    onChange={(event) =>
                      update("group", event.target.value as TourForm["group"])
                    }
                  >
                    {Object.entries(groups).map(([value, label]) => (
                      <option value={value} key={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                {form.children > 0 && (
                  <Field
                    label="Tuổi trẻ em"
                    hint="Có thể bổ sung sau. Tách từng tuổi bằng dấu phẩy để hỗ trợ tìm giá vé."
                  >
                    <input
                      className={inputClass}
                      key={form.children}
                      defaultValue={form.childAges.join(", ")}
                      onBlur={(event) =>
                        update(
                          "childAges",
                          event.target.value.trim()
                            ? event.target.value
                                .split(",")
                                .map((age) => Number(age.trim()))
                            : [],
                        )
                      }
                    />
                  </Field>
                )}
              </Rows>
              <details className="rounded-xl border border-slate-200 px-4 py-3">
                <summary className="cursor-pointer text-sm font-bold focus-visible:outline-main">
                  Chọn khoảng ngày trên lịch
                </summary>
                <div className="mt-3 overflow-auto [--rdp-accent-color:theme(colors.main)]">
                  <DayPicker
                    mode="range"
                    locale={vi}
                    excludeDisabled
                    disabled={{ before: new Date(today() + "T00:00:00") }}
                    max={limits.maxDays - 1}
                    selected={{
                      from: form.startDate
                        ? new Date(form.startDate + "T00:00:00")
                        : undefined,
                      to: form.endDate
                        ? new Date(form.endDate + "T00:00:00")
                        : undefined,
                    }}
                    onSelect={(range) =>
                      setForm((current) => ({
                        ...current,
                        startDate: range?.from ? dateInput(range.from) : "",
                        endDate: range?.to ? dateInput(range.to) : "",
                      }))
                    }
                  />
                </div>
              </details>
              {days > 0 && (
                <p className="text-sm font-medium text-slate-700">
                  {days} ngày · {Math.max(0, days - 1)} đêm
                </p>
              )}
            </div>
          )}
          {step === 2 && (
            <div className="space-y-4">
              <fieldset>
                <legend className="mb-2 text-sm font-medium">
                  Trải nghiệm bạn thích
                </legend>
                <StyleCards
                  selected={form.preferences}
                  onSelect={(item) =>
                    update("preferences", toggle(form.preferences, item))
                  }
                />
              </fieldset>
              <Rows>
                <Field label="Nhịp độ chuyến đi">
                  <select
                    className={inputClass}
                    value={form.pace}
                    onChange={(event) =>
                      update("pace", event.target.value as TourForm["pace"])
                    }
                  >
                    {Object.entries(pace).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
              </Rows>
              <details className="space-y-3 rounded-xl border border-slate-200 p-4">
                <summary className="cursor-pointer text-sm font-bold focus-visible:outline-main">
                  Yêu cầu riêng và hỗ trợ di chuyển
                </summary>
                <Rows>
                  <Field label="Yêu cầu ăn uống">
                    <input
                      className={inputClass}
                      value={form.dietary}
                      maxLength={250}
                      onChange={(event) =>
                        update("dietary", event.target.value)
                      }
                    />
                  </Field>
                  <Field
                    label="Địa điểm nhất định muốn đến"
                    hint="Tách từng địa điểm bằng dấu phẩy."
                  >
                    <input
                      className={inputClass}
                      maxLength={250}
                      defaultValue={form.requiredPlaces.join(", ")}
                      onBlur={(event) =>
                        update(
                          "requiredPlaces",
                          splitLabels(event.target.value, 8),
                        )
                      }
                    />
                  </Field>
                  <Field
                    label="Địa điểm muốn tránh"
                    hint="Tách từng địa điểm bằng dấu phẩy."
                  >
                    <input
                      className={inputClass}
                      maxLength={250}
                      defaultValue={form.excludedPlaces.join(", ")}
                      onBlur={(event) =>
                        update(
                          "excludedPlaces",
                          splitLabels(event.target.value, 8),
                        )
                      }
                    />
                  </Field>
                  <Field label="Nhu cầu hỗ trợ di chuyển">
                    <input
                      className={inputClass}
                      value={form.mobility}
                      maxLength={250}
                      onChange={(event) =>
                        update("mobility", event.target.value)
                      }
                    />
                  </Field>
                </Rows>
                <Field
                  label="Yêu cầu riêng"
                  hint="Ví dụ có người lớn tuổi hoặc cần thêm thời gian nghỉ."
                >
                  <textarea
                    rows={3}
                    className={inputClass}
                    value={form.notes}
                    maxLength={400}
                    onChange={(event) => update("notes", event.target.value)}
                  />
                </Field>
              </details>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-4">
              <Rows>
                <Field label="Mức ngân sách (VND)">
                  <input
                    type="number"
                    min={1}
                    className={inputClass}
                    value={form.budgetAmount || ""}
                    onChange={(event) =>
                      update("budgetAmount", Number(event.target.value))
                    }
                  />
                </Field>
                <Field label="Cách tính">
                  <select
                    className={inputClass}
                    value={form.budgetBasis}
                    onChange={(event) =>
                      update(
                        "budgetBasis",
                        event.target.value as TourForm["budgetBasis"],
                      )
                    }
                  >
                    <option value="TOTAL_GROUP">Tổng cho cả nhóm</option>
                    <option value="PER_PERSON">Mỗi người</option>
                  </select>
                </Field>
              </Rows>
              <label className="block rounded-xl bg-main/10 p-3 text-sm font-medium">
                Điều chỉnh ngân sách
                <input
                  aria-valuetext={
                    form.budgetAmount > 0
                      ? money(form.budgetAmount)
                      : "Chưa xác định"
                  }
                  type="range"
                  min={0}
                  max={50_000_000}
                  step={250_000}
                  value={Math.min(form.budgetAmount, 50_000_000)}
                  onChange={(event) =>
                    update("budgetAmount", Number(event.target.value))
                  }
                  className="mt-2 block w-full accent-main"
                />
                <span className="mt-1 block font-bold">
                  Cả nhóm{" "}
                  {groupBudget > 0 ? money(groupBudget) : "chưa xác định"}
                </span>
              </label>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">
                  Các khoản nằm trong ngân sách
                </legend>
                <div className="flex flex-wrap gap-2">
                  {costOptions.map((item) => (
                    <Pick
                      key={item}
                      active={form.includedCosts.includes(item)}
                      onClick={() =>
                        update(
                          "includedCosts",
                          toggle(form.includedCosts, item),
                        )
                      }
                    >
                      {categoryNames[item]}
                    </Pick>
                  ))}
                </div>
              </fieldset>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="accent-main"
                  checked={form.flexibleBudget}
                  onChange={(event) =>
                    update("flexibleBudget", event.target.checked)
                  }
                />{" "}
                Có thể điều chỉnh ngân sách
              </label>
            </div>
          )}
          {step === 3 && (
            <section
              className="mt-6 space-y-4 border-t border-slate-100 pt-5"
              aria-label="Phương tiện"
            >
              <h3 className="text-lg font-bold">Di chuyển</h3>
              <Rows>
                <Field label="Phương tiện chính">
                  <select
                    className={inputClass}
                    value={form.transport}
                    onChange={(event) =>
                      update(
                        "transport",
                        event.target.value as TourForm["transport"],
                      )
                    }
                  >
                    {Object.entries(vehicle).map(([value, label]) => (
                      <option value={value} key={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Di chuyển tại điểm đến">
                  <select
                    className={inputClass}
                    value={form.localTransport}
                    onChange={(event) =>
                      update("localTransport", event.target.value)
                    }
                  >
                    {[
                      "",
                      "Taxi",
                      "Xe thuê",
                      "Xe công cộng",
                      "Đi bộ",
                      "Xe cá nhân",
                    ].map((value) => (
                      <option key={value} value={value}>
                        {value || "Để AI gợi ý"}
                      </option>
                    ))}
                  </select>
                </Field>
              </Rows>
              {["AIR", "AUTO"].includes(form.transport) && (
                <Rows>
                  <Field
                    label="Mã sân bay đi"
                    hint="Không bắt buộc. Ví dụ SGN."
                  >
                    <input
                      maxLength={3}
                      className={inputClass + " uppercase"}
                      value={form.departureAirport}
                      onChange={(event) =>
                        update(
                          "departureAirport",
                          event.target.value.toUpperCase(),
                        )
                      }
                    />
                  </Field>
                  <Field
                    label="Mã sân bay đến"
                    hint="Không bắt buộc. Ví dụ DAD."
                  >
                    <input
                      maxLength={3}
                      className={inputClass + " uppercase"}
                      value={form.arrivalAirport}
                      onChange={(event) =>
                        update(
                          "arrivalAirport",
                          event.target.value.toUpperCase(),
                        )
                      }
                    />
                  </Field>
                </Rows>
              )}
            </section>
          )}
          {step === 3 &&
            (days === 1 ? (
              <p className="mt-5 rounded-xl bg-main/10 p-3 text-sm">
                Chuyến đi trong ngày không cần tìm chỗ ở.
              </p>
            ) : (
              <div className="space-y-4">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-main"
                    checked={form.lodging}
                    onChange={(event) =>
                      update("lodging", event.target.checked)
                    }
                  />{" "}
                  Cần tìm chỗ ở
                </label>
                {form.lodging && (
                  <Rows>
                    <Field label="Loại lưu trú">
                      <select
                        className={inputClass}
                        value={form.lodgingType}
                        onChange={(event) =>
                          update("lodgingType", event.target.value)
                        }
                      >
                        {["", "Khách sạn", "Homestay", "Resort", "Căn hộ"].map(
                          (value) => (
                            <option key={value} value={value}>
                              {value || "Mọi loại lưu trú"}
                            </option>
                          ),
                        )}
                      </select>
                    </Field>
                    <Field label="Hạng khách sạn">
                      <select
                        className={inputClass}
                        value={form.hotelClass}
                        onChange={(event) =>
                          update("hotelClass", event.target.value)
                        }
                      >
                        {["", "2 sao", "3 sao", "4 sao", "5 sao"].map(
                          (value) => (
                            <option key={value} value={value}>
                              {value || "Linh hoạt"}
                            </option>
                          ),
                        )}
                      </select>
                    </Field>
                    <Field label="Số phòng">
                      <input
                        type="number"
                        min={1}
                        className={inputClass}
                        value={form.rooms}
                        onChange={(event) =>
                          update("rooms", Number(event.target.value))
                        }
                      />
                    </Field>
                    <Field label="Số khách mỗi phòng">
                      <input
                        type="number"
                        min={1}
                        className={inputClass}
                        value={form.guestsPerRoom}
                        onChange={(event) =>
                          update("guestsPerRoom", Number(event.target.value))
                        }
                      />
                    </Field>
                    <Field label="Khu vực muốn ở">
                      <input
                        className={inputClass}
                        maxLength={100}
                        value={form.hotelArea}
                        onChange={(event) =>
                          update("hotelArea", event.target.value)
                        }
                      />
                    </Field>
                    <Field
                      label="Tiện nghi"
                      hint="Tách từng tiện nghi bằng dấu phẩy."
                    >
                      <input
                        className={inputClass}
                        maxLength={160}
                        defaultValue={form.amenities.join(", ")}
                        onBlur={(event) =>
                          update("amenities", splitLabels(event.target.value))
                        }
                      />
                    </Field>
                  </Rows>
                )}
              </div>
            ))}
          {step === reviewStep && (
            <div className="space-y-3">
              <img
                src={selected[0]?.thumbnail_url || cover}
                alt=""
                className="mb-5 aspect-[3/1] w-full rounded-2xl object-cover"
              />
              <Review
                label="Điểm đến"
                edit={() => editStep(0)}
                value={
                  form.departure +
                  " → " +
                  (form.suggestDestination
                    ? "AI gợi ý"
                    : selected.map((item) => item.name).join(", "))
                }
              />
              <Review
                label="Thời gian và nhóm khách"
                edit={() => editStep(1)}
                value={
                  (form.startDate && form.endDate
                    ? shortDate(form.startDate) +
                      " – " +
                      shortDate(form.endDate) +
                      " · "
                    : "") +
                  travelers +
                  " khách · " +
                  groups[form.group]
                }
              />
              <Review
                label="Di chuyển"
                edit={() => editStep(3)}
                value={
                  vehicle[form.transport] +
                  (form.localTransport
                    ? " · Tại điểm đến: " + form.localTransport
                    : "")
                }
              />
              <Review
                label="Ngân sách cả nhóm"
                edit={() => editStep(3)}
                value={
                  money(groupBudget) +
                  " · " +
                  (includedCosts
                    .map((item) => categoryNames[item])
                    .join(", ") || "Chưa chọn khoản chi")
                }
              />
              <Review
                label="Lưu trú"
                edit={() => editStep(3)}
                value={
                  days <= 1 || !form.lodging
                    ? "Không cần lưu trú"
                    : form.rooms +
                      " phòng · " +
                      (form.lodgingType || "Loại phòng linh hoạt")
                }
              />
              <Review
                label="Sở thích"
                edit={() => editStep(2)}
                value={[
                  pace[form.pace],
                  ...form.preferences,
                  ...form.requiredPlaces,
                ].join(" · ")}
              />
              {[
                form.dietary,
                form.mobility,
                form.notes,
                ...form.excludedPlaces,
              ].some(Boolean) && (
                <Review
                  label="Ràng buộc chuyến đi"
                  edit={() => editStep(2)}
                  value={[
                    form.dietary,
                    form.mobility,
                    form.notes,
                    form.excludedPlaces.length
                      ? "Tránh " + form.excludedPlaces.join(", ")
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              )}
              {!user && (
                <p className="rounded-xl bg-main/10 p-3 text-sm">
                  <Link to="/login" className="font-bold underline">
                    Đăng nhập
                  </Link>{" "}
                  để gửi yêu cầu. Bản nháp được giữ trong phiên trình duyệt này.
                </p>
              )}
            </div>
          )}
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"
            >
              {error}
            </p>
          )}
          <div className="sticky bottom-0 z-10 mt-6 flex flex-wrap justify-between gap-2 border-t border-slate-100 bg-white py-3 lg:static lg:pb-0 lg:pt-5">
            {step > 0 ? (
              <button
                type="button"
                className={secondary}
                disabled={busy}
                onClick={() => editStep(step - 1)}
              >
                Quay lại
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className={primary}
              disabled={
                busy ||
                (step === reviewStep && (!user || config?.configured === false))
              }
            >
              {busy
                ? "Đang gửi…"
                : step === reviewStep
                  ? "Tạo tour với AI"
                  : "Tiếp tục"}
            </button>
          </div>
        </form>
        <aside
          aria-label="Tóm tắt chuyến đi"
          className="sticky top-4 hidden min-w-0 xl:block"
        >
          <TripSummary
            form={form}
            selected={selected}
            days={days}
            budget={groupBudget}
          />
        </aside>
      </div>
    </TourShell>
  );
}

function splitLabels(value: string, max = 12) {
  return value
    .split(",")
    .map((item) => item.trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, max);
}

function Review({
  label,
  value,
  edit,
}: {
  label: string;
  value: string;
  edit: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm">
      <div>
        <div className="font-bold">{label}</div>
        <p className="mt-1 text-slate-600">{value}</p>
      </div>
      <button
        type="button"
        onClick={edit}
        aria-label={"Sửa " + label}
        className="shrink-0 rounded px-1 font-medium underline focus-visible:outline-main"
      >
        Sửa
      </button>
    </div>
  );
}
