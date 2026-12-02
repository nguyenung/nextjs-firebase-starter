import { DISCOUNT_TYPE, type DiscountType } from "@/lib/db/types";

/**
 * Smallest amount an order may cost, in VND. Payments are bank transfers and a paid order is one
 * that received money, so there are no free orders; product prices and discounts must keep every
 * order at or above this.
 */
export const MIN_ORDER_AMOUNT = 10_000;

/** Structural, so it accepts Admin SDK Timestamps without importing them here. */
type Moment = { toMillis(): number };

/** The parts of a product price needs; matches `ProductDocument`. */
export type PricedProduct = {
  price: number;
  discount?: {
    type: DiscountType;
    value: number;
    startsAt: Moment | null;
    endsAt: Moment | null;
  } | null;
};

export type EffectivePrice = {
  /** The product's price before discounts. */
  listPrice: number;
  /** VND taken off by the product's discount at that moment; 0 when none applies. */
  discount: number;
  /** What a new order costs: `listPrice - discount`. */
  price: number;
  /** The percentage of a percentage discount in effect, for display; null otherwise. */
  percentOff: number | null;
};

export function isDiscountActive(discount: NonNullable<PricedProduct["discount"]>, now: Date): boolean {
  const time = now.getTime();
  if (discount.startsAt && time < discount.startsAt.toMillis()) return false;
  if (discount.endsAt && time >= discount.endsAt.toMillis()) return false;
  return true;
}

/**
 * The price a new order for this product costs at `now`. The one place prices are computed: the
 * home page, checkout and order creation all call it. Percentages round the discount down to whole
 * VND, and a discount never takes the price below MIN_ORDER_AMOUNT (the admin form already
 * prevents that; this guards older or hand-edited data).
 */
export function getEffectivePrice(product: PricedProduct, now: Date): EffectivePrice {
  const listPrice = product.price;
  const discount = product.discount;
  if (!discount || !isDiscountActive(discount, now)) {
    return { listPrice, discount: 0, price: listPrice, percentOff: null };
  }

  const raw = discount.type === DISCOUNT_TYPE.PERCENT ? Math.floor((listPrice * discount.value) / 100) : discount.value;
  const maxDiscount = Math.max(listPrice - MIN_ORDER_AMOUNT, 0);
  const amount = Math.min(Math.max(Math.floor(raw), 0), maxDiscount);
  return {
    listPrice,
    discount: amount,
    price: listPrice - amount,
    percentOff: amount > 0 && discount.type === DISCOUNT_TYPE.PERCENT ? discount.value : null,
  };
}

/** Customers type codes in any case and may paste spaces; ids are stored uppercase. */
export function normalizePromoCode(input: string): string {
  return input.trim().toUpperCase();
}

export const PROMO_REJECTION = {
  NOT_FOUND: "not_found",
  INACTIVE: "inactive",
  NOT_STARTED: "not_started",
  EXPIRED: "expired",
  /** Every allowed redemption is taken. */
  EXHAUSTED: "exhausted",
  /** This user has used it as many times as allowed. */
  USER_LIMIT: "user_limit",
  /** Not valid for this product. */
  PRODUCT: "product",
  /** The price after the product discount is below the code's minimum. */
  MIN_ORDER: "min_order",
  /** The code would bring the amount to pay below MIN_ORDER_AMOUNT; rejected, not reduced. */
  BELOW_MINIMUM: "below_minimum",
} as const;

export type PromoRejection = (typeof PROMO_REJECTION)[keyof typeof PROMO_REJECTION];

/** The parts of a promo code the evaluation needs; matches `PromoCodeDocument`. */
export type PromoTerms = {
  type: DiscountType;
  value: number;
  maxDiscount: number | null;
  minOrderAmount: number | null;
  productCodes: string[] | null;
  startsAt: Moment | null;
  endsAt: Moment | null;
  maxRedemptions: number | null;
  perUserLimit: number | null;
  redemptionCount: number;
  active: boolean;
};

/** Why a code was turned down; for MIN_ORDER, also the code's minimum, so the message can name it. */
export type PromoRefusal = { ok: false; reason: PromoRejection; minOrderAmount?: number };

export type PromoEvaluation = { ok: true; discount: number } | PromoRefusal;

/**
 * Whether a promo code applies to an order, and how much it takes off. `price` is the price after
 * the product's own discount: codes stack on top of it. Pure, so the checkout preview and the
 * order transaction (which passes the counts it read inside the transaction) decide the same way.
 */
export function evaluatePromoCode(
  promo: PromoTerms | null,
  order: { productCode: string; price: number; now: Date; userRedemptions: number },
): PromoEvaluation {
  const reject = (reason: PromoRejection): PromoEvaluation => ({ ok: false, reason });
  if (!promo) return reject(PROMO_REJECTION.NOT_FOUND);
  if (!promo.active) return reject(PROMO_REJECTION.INACTIVE);

  const time = order.now.getTime();
  if (promo.startsAt && time < promo.startsAt.toMillis()) return reject(PROMO_REJECTION.NOT_STARTED);
  if (promo.endsAt && time >= promo.endsAt.toMillis()) return reject(PROMO_REJECTION.EXPIRED);
  if (promo.maxRedemptions !== null && promo.redemptionCount >= promo.maxRedemptions) {
    return reject(PROMO_REJECTION.EXHAUSTED);
  }
  if (promo.perUserLimit !== null && order.userRedemptions >= promo.perUserLimit) {
    return reject(PROMO_REJECTION.USER_LIMIT);
  }
  if (promo.productCodes !== null && !promo.productCodes.includes(order.productCode)) {
    return reject(PROMO_REJECTION.PRODUCT);
  }
  if (promo.minOrderAmount !== null && order.price < promo.minOrderAmount) {
    return { ok: false, reason: PROMO_REJECTION.MIN_ORDER, minOrderAmount: promo.minOrderAmount };
  }

  let discount = promo.type === DISCOUNT_TYPE.PERCENT ? Math.floor((order.price * promo.value) / 100) : promo.value;
  if (promo.type === DISCOUNT_TYPE.PERCENT && promo.maxDiscount !== null) discount = Math.min(discount, promo.maxDiscount);
  discount = Math.max(Math.floor(discount), 0);
  if (order.price - discount < MIN_ORDER_AMOUNT) return reject(PROMO_REJECTION.BELOW_MINIMUM);
  return { ok: true, discount };
}
