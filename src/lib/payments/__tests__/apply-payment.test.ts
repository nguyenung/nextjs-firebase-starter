import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";

import { ORDER_STATUS } from "@/lib/db/types";
import { applyPayment, OVERPAYMENT_TOLERANCE } from "@/lib/payments/apply-payment";

const NOW = Timestamp.fromMillis(1_700_000_000_000);
const EARLIER = Timestamp.fromMillis(1_600_000_000_000);
const unpaid = { amount: 199_000, paidAmount: 0, paidAt: null };

describe("applyPayment", () => {
  it("marks an exact payment paid", () => {
    expect(applyPayment(unpaid, 199_000, NOW)).toEqual({ paidAmount: 199_000, status: ORDER_STATUS.PAID, paidAt: NOW, needsAttention: false });
  });

  it("marks a short payment partial, without paidAt", () => {
    expect(applyPayment(unpaid, 100_000, NOW)).toEqual({
      paidAmount: 100_000,
      status: ORDER_STATUS.PARTIAL,
      paidAt: null,
      needsAttention: true,
    });
  });

  it.each([
    ["rounded up a little", 199_449],
    ["at the tolerance", 199_000 + OVERPAYMENT_TOLERANCE],
  ])("marks a payment %s overpaid without needing an admin", (_, received) => {
    expect(applyPayment(unpaid, received, NOW)).toEqual({
      paidAmount: received,
      status: ORDER_STATUS.OVERPAID,
      paidAt: NOW,
      needsAttention: false,
    });
  });

  it("needs an admin for an overpayment just above the tolerance", () => {
    expect(applyPayment(unpaid, 199_000 + OVERPAYMENT_TOLERANCE + 1, NOW).needsAttention).toBe(true);
  });

  it("marks a larger payment overpaid, needing an admin", () => {
    expect(applyPayment(unpaid, 210_000, NOW)).toEqual({
      paidAmount: 210_000,
      status: ORDER_STATUS.OVERPAID,
      paidAt: NOW,
      needsAttention: true,
    });
  });

  it("adds the rest of a partial payment", () => {
    expect(applyPayment({ ...unpaid, paidAmount: 100_000 }, 99_000, NOW)).toEqual({
      paidAmount: 199_000,
      status: ORDER_STATUS.PAID,
      paidAt: NOW,
      needsAttention: false,
    });
  });

  it("keeps the first paidAt when more money arrives", () => {
    expect(applyPayment({ ...unpaid, paidAmount: 199_000, paidAt: EARLIER }, 10_000, NOW)).toEqual({
      paidAmount: 209_000,
      status: ORDER_STATUS.OVERPAID,
      paidAt: EARLIER,
      needsAttention: true,
    });
  });
});
