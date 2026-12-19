import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCalendarDays,
  faCheck,
  faLocationDot,
  faMagnifyingGlass,
  faMinus,
  faPlus,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import type { DestinationType } from "../../types/detination.types";
import type { TourForm } from "./ai-tour-api";
import { inputClass, money, shortDate } from "./AiTourUi";
import stylePhotos from "../../assets/images/AiTours/travel-styles.jpg";

export const tripStyles = [
  "Biển",
  "Thiên nhiên",
  "Ẩm thực",
  "Văn hóa",
  "Nghỉ dưỡng",
  "Mạo hiểm",
  "Mua sắm",
  "Hoạt động gia đình",
];
export const vehicle = {
  AUTO: "Để AI gợi ý",
  AIR: "Máy bay",
  TRAIN: "Tàu hỏa",
  BUS: "Xe khách",
  CAR: "Xe cá nhân",
};
const fold = (query: string) =>
  query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

export function DestinationCards({
  items,
  selected,
  onSelect,
}: {
  items: DestinationType[];
  selected: number[];
  onSelect: (id: number) => void;
}) {
  const [search, setSearch] = useState("");
  const matching = items.filter((item) =>
    fold(item.name).includes(fold(search.trim())),
  );
  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className="sr-only">Tìm điểm đến</span>
        <FontAwesomeIcon
          icon={faMagnifyingGlass}
          className="pointer-events-none absolute left-3 top-3.5 text-slate-500"
        />
        <input
          type="search"
          className={inputClass + " pl-10"}
          value={search}
          placeholder="Tìm điểm đến, ví dụ Đà Lạt"
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {!matching.length && (
        <p className="text-sm text-slate-600" role="status">
          {items.length
            ? "Chưa tìm thấy điểm đến phù hợp."
            : "Danh mục điểm đến đang trống."}
        </p>
      )}
      <div className="grid max-h-[26rem] grid-cols-2 gap-2.5 overflow-auto p-1 sm:grid-cols-3">
        {matching.map((item) => {
          const active = selected.includes(item.destination_id);
          return (
            <button
              key={item.destination_id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(item.destination_id)}
              className={
                "group relative min-w-0 overflow-hidden rounded-xl border text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-main " +
                (active
                  ? "border-main bg-main/10 ring-1 ring-main"
                  : "border-slate-200 bg-white hover:border-main")
              }
            >
              {item.thumbnail_url ? (
                <img
                  alt=""
                  src={item.thumbnail_url}
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover"
                />
              ) : (
                <div className="grid aspect-[4/3] place-items-center bg-main/10 text-main">
                  <FontAwesomeIcon icon={faLocationDot} size="lg" />
                </div>
              )}
              <span className="flex min-h-11 items-center justify-between gap-1.5 px-2.5 py-2 text-sm font-bold">
                {item.name}
                {active && <FontAwesomeIcon icon={faCheck} aria-hidden />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function StyleCards({
  selected,
  onSelect,
}: {
  selected: string[];
  onSelect: (item: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tripStyles.map((name, index) => {
        const active = selected.includes(name);
        return (
          <button
            type="button"
            key={name}
            aria-pressed={active}
            onClick={() => onSelect(name)}
            className={
              "relative overflow-hidden rounded-xl border text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-main " +
              (active
                ? "border-main bg-main/10 ring-1 ring-main"
                : "border-slate-200 bg-white hover:border-main")
            }
          >
            <span
              aria-hidden
              className="block aspect-square"
              style={{
                backgroundImage: `url(${stylePhotos})`,
                backgroundSize: "400% 200%",
                backgroundPosition: `${(index % 4) * (100 / 3)}% ${index < 4 ? 0 : 100}%`,
              }}
            />
            {active && (
              <span
                className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-main text-xs font-bold text-slate-950"
                aria-hidden
              >
                <FontAwesomeIcon icon={faCheck} />
              </span>
            )}
            <span className="flex min-h-11 items-center px-2.5 py-2 text-sm font-bold leading-snug">
              {name}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function GuestCounter({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const button =
    "grid h-11 w-11 shrink-0 place-items-center rounded-full border border-slate-200 bg-white hover:border-main focus-visible:outline-main disabled:opacity-35";
  return (
    <div
      className="flex min-h-16 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3"
      role="group"
      aria-label={label}
    >
      <span className="text-sm font-medium">{label}</span>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          className={button}
          aria-label={"Giảm " + label.toLowerCase()}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          <FontAwesomeIcon icon={faMinus} />
        </button>
        <output
          className="min-w-5 text-center text-sm font-bold tabular-nums"
          aria-label={label}
        >
          {value}
        </output>
        <button
          type="button"
          className={button}
          aria-label={"Tăng " + label.toLowerCase()}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          <FontAwesomeIcon icon={faPlus} />
        </button>
      </div>
    </div>
  );
}

export function TripSummary({
  form,
  selected,
  days,
  budget,
  compact,
}: {
  form: TourForm;
  selected: DestinationType[];
  days: number;
  budget: number;
  compact?: boolean;
}) {
  const destination = selected.map((item) => item.name).join(" · ");
  const thumbnail = selected[0]?.thumbnail_url;
  const missing = [
    !form.departure.trim() && "điểm khởi hành",
    !destination && !form.suggestDestination && "điểm đến",
    days <= 0 && "ngày đi",
    budget <= 0 && "ngân sách",
  ].filter(Boolean);
  const rows = [
    ["Khởi hành", form.departure || "Chưa chọn"],
    [
      "Thời gian",
      days > 0
        ? shortDate(form.startDate) +
          (days > 1 ? " – " + shortDate(form.endDate) : "")
        : "Chưa chọn",
    ],
    ["Số khách", form.adults + form.children + " khách"],
    ["Di chuyển", vehicle[form.transport]],
    [
      "Lưu trú",
      days === 1 || !form.lodging ? "Không cần" : form.rooms + " phòng",
    ],
  ];
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {!compact && thumbnail && (
        <img
          src={thumbnail}
          alt=""
          className="aspect-[16/9] w-full object-cover"
        />
      )}
      {!compact && !thumbnail && (
        <div className="grid aspect-[16/9] place-items-center bg-gradient-to-br from-main/20 to-secondary/30 text-main">
          <FontAwesomeIcon icon={faLocationDot} size="2x" aria-hidden />
        </div>
      )}
      <div className="space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-bold">Chuyến đi của bạn</h2>
          <p className="mt-1 text-sm text-slate-700">
            <FontAwesomeIcon
              icon={
                form.suggestDestination ? faWandMagicSparkles : faLocationDot
              }
              className="mr-1 text-main"
            />{" "}
            {destination ||
              (form.suggestDestination
                ? "AI sẽ gợi ý điểm đến"
                : "Chưa chọn điểm đến")}
          </p>
          {days > 0 && (
            <p className="mt-1 text-xs text-slate-600">
              <FontAwesomeIcon icon={faCalendarDays} className="mr-1" /> {days}{" "}
              ngày · {days - 1} đêm
            </p>
          )}
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-slate-600">{label}</dt>
              <dd className="break-words text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        {!!form.preferences.length && (
          <div className="flex flex-wrap gap-1.5">
            {form.preferences.map((item) => (
              <span
                className="rounded-full bg-main/10 px-2 py-1 text-xs font-medium"
                key={item}
              >
                {item}
              </span>
            ))}
          </div>
        )}
        <div className="rounded-xl bg-main/10 p-3">
          <p className="text-xs font-medium text-slate-700">
            Ngân sách cả nhóm
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums">
            {budget > 0 ? money(budget) : "Chưa xác định"}
          </p>
        </div>
        {missing.length > 0 && (
          <p className="text-xs text-slate-600">
            Bạn còn cần chọn {missing.join(", ")}.
          </p>
        )}
      </div>
    </div>
  );
}
