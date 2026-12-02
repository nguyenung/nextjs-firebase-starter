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
