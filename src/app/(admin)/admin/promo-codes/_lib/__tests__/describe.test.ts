import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";

import {
  describeConditions,
  describeDiscount,
  describeUsage,
  getPromoStatus,
  PROMO_STATUS,
} from "@/app/(admin)/admin/promo-codes/_lib/describe";
import { DISCOUNT_TYPE, type PromoCodeDocument } from "@/lib/db/types";

const NOW = new Date("2026-12-10T00:00:00Z");
const at = (iso: string) => Timestamp.fromDate(new Date(iso));

const PROMO: PromoCodeDocument = {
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
  createdAt: at("2026-12-01T00:00:00Z"),
  updatedAt: at("2026-12-01T00:00:00Z"),
};

describe("getPromoStatus", () => {
  it.each([
    ["running", PROMO, PROMO_STATUS.ACTIVE],
    ["turned off, whatever else", { ...PROMO, active: false, endsAt: at("2026-12-01T00:00:00Z") }, PROMO_STATUS.OFF],
    ["before its start", { ...PROMO, startsAt: at("2026-12-11T00:00:00Z") }, PROMO_STATUS.NOT_STARTED],
    ["at its end", { ...PROMO, endsAt: at("2026-12-10T00:00:00Z") }, PROMO_STATUS.EXPIRED],
    ["with every use taken", { ...PROMO, maxRedemptions: 3, redemptionCount: 3 }, PROMO_STATUS.EXHAUSTED],
    ["with a limit lowered below the uses", { ...PROMO, maxRedemptions: 2, redemptionCount: 3 }, PROMO_STATUS.EXHAUSTED],
  ])("is %s", (_, promo, status) => {
    expect(getPromoStatus(promo, NOW)).toBe(status);
  });
});

describe("promo descriptions", () => {
  it("describes the discount", () => {
    expect(describeDiscount(PROMO)).toBe("−10%");
    expect(describeDiscount({ ...PROMO, maxDiscount: 50_000 })).toMatch(/^−10% \(tối đa 50\.000/);
    expect(describeDiscount({ ...PROMO, type: DISCOUNT_TYPE.FIXED, value: 50_000 })).toMatch(/^−50\.000/);
  });

  it("lists only the conditions the code has", () => {
    expect(describeConditions(PROMO)).toEqual([]);
    expect(describeConditions({ ...PROMO, productCodes: ["pro"], perUserLimit: 1 })).toEqual(["Gói: pro", "1 lượt/người"]);
  });

  it("shows usage against the total limit", () => {
    expect(describeUsage({ redemptionCount: 3, maxRedemptions: 10 })).toBe("3 / 10");
    expect(describeUsage({ redemptionCount: 3, maxRedemptions: null })).toBe("3 / ∞");
  });
});
