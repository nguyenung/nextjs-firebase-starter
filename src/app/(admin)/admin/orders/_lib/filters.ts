import { PRODUCT_CODE_PATTERN, PROMO_CODE_PATTERN } from "@/lib/db/types";
import { normalizePromoCode } from "@/lib/pricing";

/** Order list filters as they appear in the URL; "" means not filtered. */
export type OrderFilters = {
  /** Customer email, as typed. */
  email: string;
  productCode: string;
  /** Uppercase. */
  promoCode: string;
  /** Vietnam calendar dates, "YYYY-MM-DD". */
  from: string;
  to: string;
};

export const EMPTY_ORDER_FILTERS: OrderFilters = { email: "", productCode: "", promoCode: "", from: "", to: "" };

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
// Vietnam is UTC+7 all year
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Start of a Vietnam calendar day, or null when `value` is not a real date. */
function vietnamDayStart(value: string): Date | null {
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  // Date.UTC rolls over impossible dates (Feb 30 → Mar 2); treat them as not set
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return new Date(utc - VIETNAM_OFFSET_MS);
}

/** Reads the filters from search params, dropping anything malformed instead of failing. */
export function parseOrderFilters(params: Record<string, string | string[] | undefined>): OrderFilters {
  const productCode = text(params.product, 50);
  const promoCode = normalizePromoCode(text(params.promo, 32));
  const from = text(params.from, 10);
  const to = text(params.to, 10);
  return {
    email: text(params.email, 254),
    productCode: PRODUCT_CODE_PATTERN.test(productCode) ? productCode : "",
    promoCode: PROMO_CODE_PATTERN.test(promoCode) ? promoCode : "",
    from: vietnamDayStart(from) ? from : "",
    to: vietnamDayStart(to) ? to : "",
  };
}

/**
 * The creation-time range the dates select, in Vietnam time: from the start of `from` up to the
 * end of `to` (exclusive start of the next day). Null when neither date is set.
 */
export function getDateRange(filters: OrderFilters): { since: Date | null; until: Date | null } | null {
  if (!filters.from && !filters.to) return null;
  const since = filters.from ? vietnamDayStart(filters.from) : null;
  const toStart = filters.to ? vietnamDayStart(filters.to) : null;
  return { since, until: toStart ? new Date(toStart.getTime() + DAY_MS) : null };
}

export function hasOrderFilters(filters: OrderFilters): boolean {
  return Object.values(filters).some((value) => value !== "");
}

/** The set filters as search params, in a fixed order. */
export function orderFilterParams(filters: OrderFilters): [string, string][] {
  const entries: [string, string][] = [
    ["email", filters.email],
    ["product", filters.productCode],
    ["promo", filters.promoCode],
    ["from", filters.from],
    ["to", filters.to],
  ];
  return entries.filter(([, value]) => value !== "");
}

/** "2026-12-01" → "01/12/2026". */
function formatFilterDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

/** "từ 01/12/2026 đến 31/12/2026", "từ 01/12/2026", "đến 31/12/2026", or null without dates. */
export function describeDateRange(filters: OrderFilters): string | null {
  const parts = [
    filters.from ? `từ ${formatFilterDate(filters.from)}` : null,
    filters.to ? `đến ${formatFilterDate(filters.to)}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : null;
}
