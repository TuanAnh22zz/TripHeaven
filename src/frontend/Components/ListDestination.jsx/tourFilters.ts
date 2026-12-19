import type { Tour } from "../../types/tour.types";
import {
  getDiscountedPrice,
  normalizeDiscountPercent,
} from "../../utils/price";

export const sortOptions = {
  newest: "Mới nhất",
  priceAsc: "Giá thấp đến cao",
  priceDesc: "Giá cao đến thấp",
  daysAsc: "Thời lượng ngắn nhất",
  daysDesc: "Thời lượng dài nhất",
};

export type Filters = {
  query: string;
  price: number | null;
  days: number | null;
  destinations: string[];
  types: number[];
  sort: keyof typeof sortOptions;
};

export const defaultFilters: Filters = {
  query: "",
  price: null,
  days: null,
  destinations: [],
  types: [],
  sort: "newest",
};

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function getTourPriceOptions(tour: Tour) {
  return (tour.price_options ?? []).filter(({ price }) => {
    const amount = Number(price);
    return Number.isFinite(amount) && amount > 0;
  });
}

export function getTourPrice(tour: Tour) {
  const prices = getTourPriceOptions(tour).map(({ price }) => Number(price));
  return prices.length
    ? getDiscountedPrice(
        Math.min(...prices),
        normalizeDiscountPercent(tour.discount_percent),
      )
    : null;
}

export function indexTours(tours: Tour[]) {
  return tours.map((tour) => {
    const days = Number(tour.duration_days);
    return {
      tour,
      price: getTourPrice(tour),
      days: Number.isInteger(days) && days > 0 ? days : null,
      search: normalize(
        [
          tour.name,
          tour.description,
          tour.journey,
          tour.tourType?.name,
          ...(tour.destinations ?? []).map((destination) => destination.name),
        ].join(" "),
      ),
    };
  });
}

export function filterTours(
  tours: ReturnType<typeof indexTours>,
  filters: Filters,
) {
  const words = normalize(filters.query).split(/\s+/).filter(Boolean);
  const matches = tours.filter(
    ({ tour, price, days, search }) =>
      words.every((word) => search.includes(word)) &&
      (filters.price === null || (price !== null && price <= filters.price)) &&
      (filters.days === null || (days !== null && days <= filters.days)) &&
      (!filters.destinations.length ||
        tour.destinations?.some((destination) =>
          filters.destinations.includes(destination.slug),
        )) &&
      (!filters.types.length || filters.types.includes(tour.tour_type_id)),
  );
  if (filters.sort === "newest") return matches;
  const compare = (a: number | null, b: number | null, direction: number) => {
    if (a === null) return b === null ? 0 : 1;
    if (b === null) return -1;
    return (a - b) * direction;
  };
  return matches.sort((a, b) => {
    switch (filters.sort) {
      case "priceAsc":
        return compare(a.price, b.price, 1);
      case "priceDesc":
        return compare(a.price, b.price, -1);
      case "daysAsc":
        return compare(a.days, b.days, 1);
      case "daysDesc":
        return compare(a.days, b.days, -1);
      default:
        return 0;
    }
  });
}
