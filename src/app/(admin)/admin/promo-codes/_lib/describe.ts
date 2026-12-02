import { DISCOUNT_TYPE, type PromoCodeDocument } from "@/lib/db/types";
import { formatDateTime, formatVnd } from "@/lib/format";

export const PROMO_STATUS = {
  ACTIVE: "active",
  OFF: "off",
  NOT_STARTED: "not_started",
  EXPIRED: "expired",
  EXHAUSTED: "exhausted",
} as const;

export type PromoStatus = (typeof PROMO_STATUS)[keyof typeof PROMO_STATUS];

export const PROMO_STATUS_LABELS: Record<PromoStatus, string> = {
  [PROMO_STATUS.ACTIVE]: "Đang chạy",
  [PROMO_STATUS.OFF]: "Đã tắt",
  [PROMO_STATUS.NOT_STARTED]: "Chưa bắt đầu",
  [PROMO_STATUS.EXPIRED]: "Hết hạn",
  [PROMO_STATUS.EXHAUSTED]: "Hết lượt",
};

/** Whether customers can use the code now, as far as the code itself goes (product and amount aside). */
export function getPromoStatus(promo: PromoCodeDocument, now: Date): PromoStatus {
  if (!promo.active) return PROMO_STATUS.OFF;
  if (promo.startsAt && now < promo.startsAt.toDate()) return PROMO_STATUS.NOT_STARTED;
  if (promo.endsAt && now >= promo.endsAt.toDate()) return PROMO_STATUS.EXPIRED;
  if (promo.maxRedemptions !== null && promo.redemptionCount >= promo.maxRedemptions) return PROMO_STATUS.EXHAUSTED;
  return PROMO_STATUS.ACTIVE;
}

/** "−10% (tối đa 50.000 ₫)" or "−50.000 ₫". */
export function describeDiscount(promo: Pick<PromoCodeDocument, "type" | "value" | "maxDiscount">): string {
  if (promo.type === DISCOUNT_TYPE.PERCENT) {
    return promo.maxDiscount ? `−${promo.value}% (tối đa ${formatVnd(promo.maxDiscount)})` : `−${promo.value}%`;
  }
  return `−${formatVnd(promo.value)}`;
}

/** The code's conditions as short phrases; empty when it has none. */
export function describeConditions(promo: PromoCodeDocument): string[] {
  const conditions: string[] = [];
  if (promo.minOrderAmount) conditions.push(`Đơn từ ${formatVnd(promo.minOrderAmount)}`);
  if (promo.productCodes) conditions.push(`Gói: ${promo.productCodes.join(", ")}`);
  if (promo.startsAt) conditions.push(`Từ ${formatDateTime(promo.startsAt.toDate())}`);
  if (promo.endsAt) conditions.push(`Đến ${formatDateTime(promo.endsAt.toDate())}`);
  if (promo.perUserLimit) conditions.push(`${promo.perUserLimit} lượt/người`);
  return conditions;
}

/** "3 / 10", or "3 / ∞" without a total limit. */
export function describeUsage(promo: Pick<PromoCodeDocument, "redemptionCount" | "maxRedemptions">): string {
  return `${promo.redemptionCount} / ${promo.maxRedemptions ?? "∞"}`;
}

/** The list's status filter: one status, or every code. */
export const PROMO_STATUS_FILTER_ALL = "all";

export type PromoStatusFilter = PromoStatus | typeof PROMO_STATUS_FILTER_ALL;

/** Tabs in display order; the list opens on running codes. */
export const PROMO_STATUS_FILTERS: { value: PromoStatusFilter; label: string }[] = [
  { value: PROMO_STATUS.ACTIVE, label: PROMO_STATUS_LABELS[PROMO_STATUS.ACTIVE] },
  { value: PROMO_STATUS.NOT_STARTED, label: PROMO_STATUS_LABELS[PROMO_STATUS.NOT_STARTED] },
  { value: PROMO_STATUS.EXPIRED, label: PROMO_STATUS_LABELS[PROMO_STATUS.EXPIRED] },
  { value: PROMO_STATUS.EXHAUSTED, label: PROMO_STATUS_LABELS[PROMO_STATUS.EXHAUSTED] },
  { value: PROMO_STATUS.OFF, label: PROMO_STATUS_LABELS[PROMO_STATUS.OFF] },
  { value: PROMO_STATUS_FILTER_ALL, label: "Tất cả" },
];

export const DEFAULT_PROMO_STATUS_FILTER: PromoStatusFilter = PROMO_STATUS.ACTIVE;

export function parsePromoStatusFilter(value: unknown): PromoStatusFilter {
  return PROMO_STATUS_FILTERS.find((filter) => filter.value === value)?.value ?? DEFAULT_PROMO_STATUS_FILTER;
}

/**
 * Codes matching the search (start of the code, any case) and the status filter, in their order,
 * plus how many match the search in each status, for the tab counts.
 */
export function filterPromoCodes<T extends PromoCodeDocument & { code: string }>(
  promoCodes: T[],
  { search, status, now }: { search: string; status: PromoStatusFilter; now: Date },
): { items: (T & { status: PromoStatus })[]; counts: Record<PromoStatusFilter, number> } {
  const prefix = search.trim().toUpperCase();
  const matching = promoCodes
    .filter((promo) => promo.code.startsWith(prefix))
    .map((promo) => ({ ...promo, status: getPromoStatus(promo, now) }));

  const counts = Object.fromEntries(PROMO_STATUS_FILTERS.map(({ value }) => [value, 0])) as Record<
    PromoStatusFilter,
    number
  >;
  for (const promo of matching) counts[promo.status] += 1;
  counts[PROMO_STATUS_FILTER_ALL] = matching.length;

  return {
    items: status === PROMO_STATUS_FILTER_ALL ? matching : matching.filter((promo) => promo.status === status),
    counts,
  };
}
