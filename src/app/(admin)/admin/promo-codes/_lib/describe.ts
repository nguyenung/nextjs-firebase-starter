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
