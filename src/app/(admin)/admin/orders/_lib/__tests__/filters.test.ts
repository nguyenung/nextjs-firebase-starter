import { describe, expect, it } from "vitest";

import {
  describeDateRange,
  EMPTY_ORDER_FILTERS,
  getDateRange,
  hasOrderFilters,
  orderFilterParams,
  parseOrderFilters,
} from "@/app/(admin)/admin/orders/_lib/filters";

describe("parseOrderFilters", () => {
  it("reads every filter, normalizing the promo code", () => {
    expect(
      parseOrderFilters({ email: " an@example.com ", product: "pro", promo: "welcome10", from: "2026-12-01", to: "2026-12-31" }),
    ).toEqual({ email: "an@example.com", productCode: "pro", promoCode: "WELCOME10", from: "2026-12-01", to: "2026-12-31" });
  });

  it("drops malformed values instead of failing", () => {
    expect(
      parseOrderFilters({ product: "../x", promo: "a b", from: "2026-02-30", to: "yesterday", email: ["a", "b"] }),
    ).toEqual(EMPTY_ORDER_FILTERS);
  });
});

describe("getDateRange", () => {
  it("covers whole Vietnam days, from the start of `from` to the end of `to`", () => {
    expect(getDateRange({ ...EMPTY_ORDER_FILTERS, from: "2026-12-01", to: "2026-12-01" })).toEqual({
      since: new Date("2026-11-30T17:00:00Z"),
      until: new Date("2026-12-01T17:00:00Z"),
    });
  });

  it("leaves an unset side open", () => {
    expect(getDateRange({ ...EMPTY_ORDER_FILTERS, to: "2026-12-31" })).toEqual({
      since: null,
      until: new Date("2026-12-31T17:00:00Z"),
    });
  });

  it("is null without dates, so the period applies", () => {
    expect(getDateRange(EMPTY_ORDER_FILTERS)).toBeNull();
  });
});

describe("order filter helpers", () => {
  const filters = { ...EMPTY_ORDER_FILTERS, productCode: "pro", from: "2026-12-01" };

  it("turns set filters into search params", () => {
    expect(orderFilterParams(filters)).toEqual([
      ["product", "pro"],
      ["from", "2026-12-01"],
    ]);
  });

  it("knows whether anything is filtered", () => {
    expect(hasOrderFilters(filters)).toBe(true);
    expect(hasOrderFilters(EMPTY_ORDER_FILTERS)).toBe(false);
  });

  it("describes the date range", () => {
    expect(describeDateRange(filters)).toBe("từ 01/12/2026");
    expect(describeDateRange({ ...filters, to: "2026-12-31" })).toBe("từ 01/12/2026 đến 31/12/2026");
    expect(describeDateRange(EMPTY_ORDER_FILTERS)).toBeNull();
  });
});
