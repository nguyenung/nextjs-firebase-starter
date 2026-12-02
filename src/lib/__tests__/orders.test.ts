import { describe, expect, it, vi } from "vitest";

import { getOverpayment } from "@/lib/orders";
import { OVERPAYMENT_TOLERANCE } from "@/lib/payments/apply-payment";

// orders.ts also reads the session and orders; this test only needs the pure helper
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/db/order-repository", () => ({ getOrderByCode: vi.fn() }));

describe("getOverpayment", () => {
  it.each([
    ["an exact payment", 170_145],
    ["a short payment", 100_000],
  ])("is null for %s", (_, paidAmount) => {
    expect(getOverpayment({ amount: 170_145, paidAmount })).toBeNull();
  });

  it.each([
    ["rounded up a little", 171_000, 855],
    ["at the tolerance", 170_145 + OVERPAYMENT_TOLERANCE, OVERPAYMENT_TOLERANCE],
  ])("is kept, not refunded, when %s", (_, paidAmount, amount) => {
    expect(getOverpayment({ amount: 170_145, paidAmount })).toEqual({ amount, refundable: false });
  });

  it("is refundable above the tolerance", () => {
    expect(getOverpayment({ amount: 170_145, paidAmount: 170_145 + OVERPAYMENT_TOLERANCE + 1 })).toEqual({
      amount: OVERPAYMENT_TOLERANCE + 1,
      refundable: true,
    });
  });
});
