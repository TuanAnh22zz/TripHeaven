export const normalizeDiscountPercent = (discountPercent?: number | string | null): number => {
  const value = Number(discountPercent ?? 0);
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
};

export const getDiscountedPrice = (
  price: number | string,
  discountPercent?: number | string | null,
): number => {
  const basePrice = Number(price);
  if (!Number.isFinite(basePrice)) return 0;
  return Math.round(basePrice * (1 - normalizeDiscountPercent(discountPercent) / 100));
};
