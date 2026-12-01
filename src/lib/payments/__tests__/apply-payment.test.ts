import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";

import { ORDER_STATUS } from "@/lib/db/types";
import { applyPayment } from "@/lib/payments/apply-payment";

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

  it("marks a larger payment overpaid", () => {
    expect(applyPayment(unpaid, 200_000, NOW)).toEqual({
      paidAmount: 200_000,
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
    expect(applyPayment({ ...unpaid, paidAmount: 199_000, paidAt: EARLIER }, 1_000, NOW)).toEqual({
      paidAmount: 200_000,
      status: ORDER_STATUS.OVERPAID,
      paidAt: EARLIER,
      needsAttention: true,
    });
  });
});
