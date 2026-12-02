import { describe, expect, it } from "vitest";

import { DISCOUNT_TYPE } from "@/lib/db/types";
import {
  evaluatePromoCode,
  getEffectivePrice,
  MIN_ORDER_AMOUNT,
  normalizePromoCode,
  PROMO_REJECTION,
  type PricedProduct,
  type PromoTerms,
} from "@/lib/pricing";

const at = (iso: string) => ({ toMillis: () => Date.parse(iso) });
const NOW = new Date("2026-12-01T10:00:00Z");

function product(discount: PricedProduct["discount"], price = 199_000): PricedProduct {
  return { price, discount };
}

describe("getEffectivePrice", () => {
  it.each([
    ["no discount field", { price: 199_000 }],
    ["a null discount", product(null)],
  ])("charges the list price with %s", (_, item) => {
    expect(getEffectivePrice(item, NOW)).toEqual({ listPrice: 199_000, discount: 0, price: 199_000, percentOff: null });
  });

  it("takes a percentage off, rounding the discount down to whole VND", () => {
    // 15% of 199,999 is 29,999.85
    const result = getEffectivePrice(
      product({ type: DISCOUNT_TYPE.PERCENT, value: 15, startsAt: null, endsAt: null }, 199_999),
      NOW,
    );
    expect(result).toEqual({ listPrice: 199_999, discount: 29_999, price: 170_000, percentOff: 15 });
  });

  it("takes a fixed amount off", () => {
    const result = getEffectivePrice(product({ type: DISCOUNT_TYPE.FIXED, value: 50_000, startsAt: null, endsAt: null }), NOW);
    expect(result).toEqual({ listPrice: 199_000, discount: 50_000, price: 149_000, percentOff: null });
  });

  it.each([
    ["at the start", "2026-12-01T10:00:00Z", null, 50_000],
    ["just before the start", "2026-12-01T10:00:00.001Z", null, 0],
    ["just before the end", null, "2026-12-01T10:00:00.001Z", 50_000],
    ["at the end", null, "2026-12-01T10:00:00Z", 0],
    ["inside the window", "2026-11-01T00:00:00Z", "2026-12-31T00:00:00Z", 50_000],
    ["after the window", "2026-11-01T00:00:00Z", "2026-11-30T00:00:00Z", 0],
  ])("applies the discount from startsAt up to (not including) endsAt: %s", (_, startsAt, endsAt, discount) => {
    const result = getEffectivePrice(
      product({
        type: DISCOUNT_TYPE.FIXED,
        value: 50_000,
        startsAt: startsAt ? at(startsAt) : null,
        endsAt: endsAt ? at(endsAt) : null,
      }),
      NOW,
    );
    expect(result.discount).toBe(discount);
    expect(result.price).toBe(199_000 - discount);
  });

  it.each([
    ["a fixed amount", { type: DISCOUNT_TYPE.FIXED, value: 195_000 }],
    ["a percentage", { type: DISCOUNT_TYPE.PERCENT, value: 99 }],
  ])("never goes below the minimum order amount with %s", (_, discount) => {
    const result = getEffectivePrice(product({ ...discount, startsAt: null, endsAt: null }), NOW);
    expect(result.price).toBe(MIN_ORDER_AMOUNT);
    expect(result.discount).toBe(199_000 - MIN_ORDER_AMOUNT);
  });

  it("does not discount a product already at the minimum", () => {
    const result = getEffectivePrice(
      product({ type: DISCOUNT_TYPE.PERCENT, value: 50, startsAt: null, endsAt: null }, MIN_ORDER_AMOUNT),
      NOW,
    );
    expect(result).toEqual({ listPrice: MIN_ORDER_AMOUNT, discount: 0, price: MIN_ORDER_AMOUNT, percentOff: null });
  });
});

describe("evaluatePromoCode", () => {
  const BASE: PromoTerms = {
    type: DISCOUNT_TYPE.PERCENT,
    value: 10,
    maxDiscount: null,
    minOrderAmount: null,
    productCodes: null,
    startsAt: null,
    endsAt: null,
    maxRedemptions: null,
    perUserLimit: null,
    redemptionCount: 0,
    active: true,
  };
  const ORDER = { productCode: "pro", price: 499_000, now: NOW, userRedemptions: 0 };

  it("takes a percentage of the price after the product discount, rounded down", () => {
    expect(evaluatePromoCode(BASE, { ...ORDER, price: 199_999 })).toEqual({ ok: true, discount: 19_999 });
  });

  it("caps a percentage at maxDiscount", () => {
    expect(evaluatePromoCode({ ...BASE, maxDiscount: 30_000 }, ORDER)).toEqual({ ok: true, discount: 30_000 });
  });

  it("takes a fixed amount off", () => {
    expect(evaluatePromoCode({ ...BASE, type: DISCOUNT_TYPE.FIXED, value: 50_000 }, ORDER)).toEqual({
      ok: true,
      discount: 50_000,
    });
  });

  it.each([
    ["a missing code", null, ORDER, PROMO_REJECTION.NOT_FOUND],
    ["a turned-off code", { ...BASE, active: false }, ORDER, PROMO_REJECTION.INACTIVE],
    ["a code before its start", { ...BASE, startsAt: at("2026-12-01T10:00:00.001Z") }, ORDER, PROMO_REJECTION.NOT_STARTED],
    ["a code at its end", { ...BASE, endsAt: at("2026-12-01T10:00:00Z") }, ORDER, PROMO_REJECTION.EXPIRED],
    ["a code with every use taken", { ...BASE, maxRedemptions: 2, redemptionCount: 2 }, ORDER, PROMO_REJECTION.EXHAUSTED],
    ["a user at their limit", { ...BASE, perUserLimit: 1 }, { ...ORDER, userRedemptions: 1 }, PROMO_REJECTION.USER_LIMIT],
    ["another product", { ...BASE, productCodes: ["basic"] }, ORDER, PROMO_REJECTION.PRODUCT],

    [
      "a discount leaving less than the minimum amount",
      { ...BASE, type: DISCOUNT_TYPE.FIXED, value: 190_000 },
      { ...ORDER, price: 199_000 },
      PROMO_REJECTION.BELOW_MINIMUM,
    ],
  ])("rejects %s", (_, promo, order, reason) => {
    expect(evaluatePromoCode(promo, order)).toEqual({ ok: false, reason });
  });

  it("names the code's minimum when the price is below it", () => {
    expect(evaluatePromoCode({ ...BASE, minOrderAmount: 500_000 }, ORDER)).toEqual({
      ok: false,
      reason: PROMO_REJECTION.MIN_ORDER,
      minOrderAmount: 500_000,
    });
  });

  it.each([
    ["at its start", { ...BASE, startsAt: at("2026-12-01T10:00:00Z") }, ORDER],
    ["just before its end", { ...BASE, endsAt: at("2026-12-01T10:00:00.001Z") }, ORDER],
    ["with one use left", { ...BASE, maxRedemptions: 2, redemptionCount: 1 }, ORDER],
    ["below the user's limit", { ...BASE, perUserLimit: 2 }, { ...ORDER, userRedemptions: 1 }],
    ["on a listed product", { ...BASE, productCodes: ["basic", "pro"] }, ORDER],
    ["at the code's minimum", { ...BASE, minOrderAmount: 499_000 }, ORDER],
    ["leaving exactly the minimum amount", { ...BASE, type: DISCOUNT_TYPE.FIXED, value: 189_000 }, { ...ORDER, price: 199_000 }],
  ])("accepts a code %s", (_, promo, order) => {
    expect(evaluatePromoCode(promo, order)).toMatchObject({ ok: true });
  });
});

describe("normalizePromoCode", () => {
  it("trims and uppercases what the customer typed", () => {
    expect(normalizePromoCode("  welcome10 ")).toBe("WELCOME10");
  });
});
