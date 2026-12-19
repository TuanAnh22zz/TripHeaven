import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import LayoutContainer from "../All/LayoutContainer";
import tourService from "../../services/tour.service";
import destinationService from "../../services/destination.service";
import type { Tour } from "../../types/tour.types";
import type { DestinationType } from "../../types/detination.types";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/pagination";
import "swiper/css/navigation";
import { Pagination, Navigation, Autoplay } from "swiper/modules";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { faClock, faMap } from "@fortawesome/free-regular-svg-icons";
import {
  defaultFilters,
  filterTours,
  getTourPriceOptions,
  indexTours,
  sortOptions,
  type Filters,
} from "./tourFilters";
import {
  getDiscountedPrice,
  normalizeDiscountPercent,
} from "../../utils/price";

const TOURS_PER_PAGE = 3;

function RenderTrips({ tour, days }: { tour: Tour; days: number | null }) {
  const prices = getTourPriceOptions(tour);
  const discount = normalizeDiscountPercent(tour.discount_percent);
  const images = [
    ...new Set([
      tour.main_image_url,
      ...(tour.images ?? []).map(({ image_url }) => image_url),
    ]),
  ].filter((image): image is string => Boolean(image));
  const location = tour.destinations
    ?.map((destination) => destination.name)
    .join(", ");
  const href = "/trip/" + tour.tour_id;

  return (
    <article className="min-w-0">
      <div className="flex flex-wrap gap-y-4">
        <div className="w-full min-w-0 xl:w-2/5">
          {images.length > 0 ? (
            <Swiper
              slidesPerView={1}
              spaceBetween={16}
              loop={images.length > 1}
              navigation={images.length > 1}
              pagination={images.length > 1 ? { clickable: true } : false}
              modules={[Pagination, Navigation]}
              className="rounded-lg [&_.swiper-button-prev]:text-main [&_.swiper-button-next]:text-main [&_.swiper-pagination-bullet-active]:bg-main"
            >
              {images.map((image) => (
                <SwiperSlide key={image}>
                  <img
                    src={image}
                    alt={tour.name}
                    loading="lazy"
                    className="h-[240px] w-full rounded-lg object-cover sm:h-[301px]"
                  />
                </SwiperSlide>
              ))}
            </Swiper>
          ) : (
            <div className="grid h-[240px] place-items-center rounded-lg bg-gray-100 text-sm text-gray-600">
              Chưa có ảnh tour
            </div>
          )}
        </div>
        <div className="w-full min-w-0 xl:w-3/5 xl:pl-6">
          <h3 className="mb-4 break-words text-2xl font-semibold">
            <Link to={href} className="hover:text-main">
              {tour.name}
            </Link>
          </h3>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="space-y-3">
              {days !== null && (
                <p className="flex items-start gap-2">
                  <FontAwesomeIcon icon={faClock} className="mt-1 text-main" />{" "}
                  {days} ngày
                </p>
              )}
              {location && (
                <p className="flex items-start gap-2 break-words">
                  <FontAwesomeIcon
                    icon={faMap}
                    className="mt-1 shrink-0 text-main"
                  />{" "}
                  {location}
                </p>
              )}
              {tour.description && (
                <p className="line-clamp-6 break-words">{tour.description}</p>
              )}
            </div>
            <div className="space-y-3 border-t border-gray-200 pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
              {prices.length ? (
                <dl className="divide-y divide-gray-200">
                  {prices.map((option) => (
                    <div
                      key={option.price_option_id}
                      className="py-2 first:pt-0 last:pb-0"
                    >
                      <dt className="break-words text-sm font-semibold">
                        {option.option_name}
                      </dt>
                      <dd className="break-words">
                        {discount > 0 && (
                          <span className="block text-sm text-gray-600 line-through">
                            {money.format(Number(option.price))}
                          </span>
                        )}
                        <span className="text-lg font-bold text-main">
                          {money.format(
                            getDiscountedPrice(option.price, discount),
                          )}
                        </span>
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm font-semibold text-gray-700">
                  Liên hệ để biết giá
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4">
        {tour.best_season && (
          <p className="text-sm text-gray-700">
            Mùa phù hợp · {tour.best_season}
          </p>
        )}
        <Link
          to={href}
          className="ml-auto rounded-lg bg-main px-5 py-2.5 font-bold text-white transition hover:bg-secondary hover:text-black"
        >
          Xem chi tiết
        </Link>
      </div>
    </article>
  );
}

const money = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});
const fieldClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 focus:border-main focus:outline-main";

function FilterLimit({
  label,
  hint,
  range,
  value,
  onChange,
  format,
}: {
  label: string;
  hint?: string;
  range: [number, number] | null;
  value: number | null;
  onChange: (value: number | null) => void;
  format: (value: number) => string;
}) {
  if (!range)
    return <p className="text-sm text-gray-600">{label} · Chưa có dữ liệu</p>;
  const [min, max] = range;
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-1 font-semibold">{label}</legend>
      {hint && <p className="text-xs text-gray-600">{hint}</p>}
      <p className="text-sm text-gray-600">
        {value !== null
          ? "Tối đa " + format(value)
          : min === max
            ? format(max)
            : format(min) + " – " + format(max)}
      </p>
      {min !== max && (
        <input
          aria-label={label + " tối đa"}
          aria-valuetext={format(value ?? max)}
          className="w-full accent-main"
          type="range"
          min={min}
          max={max}
          step={1}
          value={value ?? max}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4 shrink-0 accent-main"
          checked={value !== null}
          onChange={(event) => onChange(event.target.checked ? max : null)}
        />
        Áp dụng giới hạn
      </label>
    </fieldset>
  );
}

function FilterChoices<T extends string | number>({
  title,
  choices,
  values,
  onChange,
}: {
  title: string;
  choices: [T, string][];
  values: T[];
  onChange: (values: T[]) => void;
}) {
  if (!choices.length) return null;
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 font-semibold">{title}</legend>
      {choices.map(([value, name]) => (
        <label key={value} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 shrink-0 accent-main"
            checked={values.includes(value)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...values, value]
                  : values.filter((item) => item !== value),
              )
            }
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}

function bounds(values: (number | null)[]): [number, number] | null {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (value === null) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return Number.isFinite(min) ? [min, max] : null;
}

function DestinationTrips({ slug }: { slug: string }) {
  const [data, setData] = useState<{
    tours: Tour[];
    destination?: DestinationType;
    missingDestination: boolean;
  } | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [filters, setFilters] = useState(defaultFilters);
  const resultsHeading = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      destinationService.getAllDestinations().catch(() => null),
      tourService.getToursByDestinationSlug(slug),
    ])
      .then(([destinations, tours]) => {
        if (!active) return;
        const destination =
          (destinations ?? []).find((item) => item.slug === slug) ??
          tours[0]?.destinations?.find((item) => item.slug === slug);
        setData({
          tours,
          destination,
          missingDestination:
            destinations !== null && !destination && !tours.length,
        });
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [slug, attempt]);

  const indexed = useMemo(() => indexTours(data?.tours ?? []), [data]);
  const matches = useMemo(
    () => filterTours(indexed, filters),
    [indexed, filters],
  );
  const options = useMemo(() => {
    const destinations = new Map<string, string>();
    const types = new Map<number, string>();
    for (const { tour } of indexed) {
      for (const destination of tour.destinations ?? []) {
        if (destination.slug !== slug)
          destinations.set(destination.slug, destination.name);
      }
      if (tour.tourType?.name) types.set(tour.tour_type_id, tour.tourType.name);
    }
    return {
      destinations: [...destinations].sort((a, b) =>
        a[1].localeCompare(b[1], "vi"),
      ),
      types: [...types].sort((a, b) => a[1].localeCompare(b[1], "vi")),
      prices: bounds(indexed.map((item) => item.price)),
      days: bounds(indexed.map((item) => item.days)),
    };
  }, [indexed, slug]);

  const change = (next: Partial<Filters>) => {
    setFilters((previous) => ({ ...previous, ...next }));
    setCurrentPage(1);
  };
  const reset = () => {
    setFilters(defaultFilters);
    setCurrentPage(1);
  };

  if (error || !data) {
    return (
      <LayoutContainer className="!px-4">
        <p role="status" className="text-center text-lg">
          {error ? "Chưa thể tải danh sách tour." : "Đang tải tour…"}
        </p>
        {error && (
          <button
            type="button"
            className="mx-auto mt-3 block font-bold text-main underline"
            onClick={() => {
              setError(false);
              setAttempt((value) => value + 1);
            }}
          >
            Thử lại
          </button>
        )}
      </LayoutContainer>
    );
  }

  const destinationName = data.destination?.name || slug.replace(/-/g, " ");
  const images = [
    ...new Set(
      [
        data.destination?.thumbnail_url,
        ...data.tours.flatMap((tour) => [
          tour.main_image_url,
          ...(tour.images ?? []).map((image) => image.image_url),
        ]),
      ].filter((image): image is string => Boolean(image)),
    ),
  ].slice(0, 4);
  const totalPages = Math.ceil(matches.length / TOURS_PER_PAGE);
  const page = Math.min(currentPage, Math.max(1, totalPages));
  const currentTours = matches.slice(
    (page - 1) * TOURS_PER_PAGE,
    page * TOURS_PER_PAGE,
  );
  const changePage = (next: number) => {
    setCurrentPage(next);
    resultsHeading.current?.focus();
  };

  if (data.missingDestination) {
    return (
      <LayoutContainer className="!px-4 text-center">
        <p role="status">Không tìm thấy điểm đến này.</p>
        <Link
          className="mt-3 inline-block font-bold text-main underline"
          to="/destination"
        >
          Xem các điểm đến
        </Link>
      </LayoutContainer>
    );
  }

  return (
    <LayoutContainer className="!px-4 xl:!px-0">
      <h1 className="mb-5 text-center text-3xl font-bold uppercase text-main sm:text-[48px]">
        {destinationName}
      </h1>
      {data.destination?.description && (
        <p className="mx-auto mb-8 mt-4 max-w-6xl text-center text-lg">
          {data.destination.description}
        </p>
      )}
      {images.length > 0 && (
        <div className="mt-2.5 overflow-hidden rounded-3xl">
          <Swiper
            slidesPerView={1}
            loop={images.length > 1}
            navigation={images.length > 1}
            pagination={{ clickable: true }}
            autoplay={
              images.length > 1
                ? { delay: 4000, disableOnInteraction: false }
                : false
            }
            modules={[Pagination, Navigation, Autoplay]}
            className="destination-banner-swiper [&_.swiper-button-prev]:text-white [&_.swiper-button-next]:text-white [&_.swiper-pagination-bullet-active]:bg-white"
          >
            {images.map((image, index) => (
              <SwiperSlide key={image}>
                <img
                  src={image}
                  alt={destinationName + " · ảnh " + (index + 1)}
                  className="h-[250px] w-full object-cover sm:h-[400px] xl:h-[660px]"
                />
              </SwiperSlide>
            ))}
          </Swiper>
        </div>
      )}
      <div className="mt-10 grid gap-8 lg:mt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
        <aside aria-label="Điều kiện lọc" className="space-y-6 lg:pr-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Điều kiện lọc</h2>
            <button
              type="button"
              onClick={reset}
              className="text-sm text-gray-700 underline"
            >
              Xóa tất cả
            </button>
          </div>
          <FilterLimit
            label="Giá thấp nhất sau giảm"
            hint="Tính theo hạng giá thấp nhất của mỗi tour, kể cả giá trẻ em nếu có."
            range={options.prices}
            value={filters.price}
            onChange={(price) => change({ price })}
            format={(value) => money.format(value)}
          />
          <FilterLimit
            label="Số ngày chuyến đi"
            range={options.days}
            value={filters.days}
            onChange={(days) => change({ days })}
            format={(value) => value + " ngày"}
          />
          <FilterChoices
            title="Các điểm đến kết hợp"
            choices={options.destinations}
            values={filters.destinations}
            onChange={(destinations) => change({ destinations })}
          />
          <FilterChoices
            title="Loại chuyến đi"
            choices={options.types}
            values={filters.types}
            onChange={(types) => change({ types })}
          />
        </aside>
        <section aria-label="Danh sách tour" className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Tìm tour</span>
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="pointer-events-none absolute left-3 top-3 text-main"
              />
              <input
                type="search"
                className={fieldClass + " pl-9"}
                value={filters.query}
                placeholder="Tìm tên tour, điểm đến, loại chuyến đi..."
                onChange={(event) => change({ query: event.target.value })}
              />
            </label>
            {filters.query && (
              <button
                type="button"
                className="text-sm text-main underline"
                onClick={() => change({ query: "" })}
              >
                Xóa từ khóa
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p
              ref={resultsHeading}
              role="status"
              tabIndex={-1}
              className="scroll-mt-6"
            >
              <strong className="text-main">{matches.length}</strong> trên{" "}
              {data.tours.length} tour phù hợp
            </p>
            <label className="flex flex-wrap items-center gap-2 text-sm">
              Sắp xếp
              <select
                className={fieldClass + " sm:w-auto"}
                value={filters.sort}
                onChange={(event) =>
                  change({ sort: event.target.value as Filters["sort"] })
                }
              >
                {Object.entries(sortOptions).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!currentTours.length ? (
            <div className="py-16 text-center text-gray-600">
              <p>
                {data.tours.length
                  ? "Không tìm thấy tour phù hợp."
                  : "Chưa có tour nào cho điểm đến này."}
              </p>
              {data.tours.length > 0 && (
                <button
                  type="button"
                  className="mt-3 font-bold text-main underline"
                  onClick={reset}
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-10 lg:space-y-20">
              {currentTours.map(({ tour, days }) => (
                <RenderTrips key={tour.tour_id} tour={tour} days={days} />
              ))}
              {totalPages > 1 && (
                <nav
                  aria-label="Phân trang tour"
                  className="flex flex-wrap items-center justify-center gap-3"
                >
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => changePage(page - 1)}
                    className="rounded-lg border border-main px-4 py-2 text-main disabled:opacity-40"
                  >
                    Trang trước
                  </button>
                  <span aria-current="page">
                    Trang {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page === totalPages}
                    onClick={() => changePage(page + 1)}
                    className="rounded-lg border border-main px-4 py-2 text-main disabled:opacity-40"
                  >
                    Trang sau
                  </button>
                </nav>
              )}
            </div>
          )}
        </section>
      </div>
    </LayoutContainer>
  );
}

export default function Trips() {
  const { slug } = useParams<{ slug: string }>();
  return slug ? <DestinationTrips key={slug} slug={slug} /> : null;
}
