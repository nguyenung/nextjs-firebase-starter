import "server-only";

import type { Timestamp } from "firebase-admin/firestore";

import type { OrderPaymentPatch } from "@/lib/db/order-repository";
import { ORDER_STATUS, type OrderDocument, type OrderStatus } from "@/lib/db/types";

/**
 * Adds a received amount to an order. Payments accumulate, so a partial payment followed by the
 * rest makes the order paid. `paidAt` is set the first time the total covers the order and kept after.
 */
export function applyPayment(
  order: Pick<OrderDocument, "amount" | "paidAmount" | "paidAt">,
  received: number,
  now: Timestamp,
): Required<OrderPaymentPatch> {
  const paidAmount = order.paidAmount + received;
  const status = paymentStatus(paidAmount, order.amount);
  const isCovered = status !== ORDER_STATUS.PARTIAL;

  return { paidAmount, status, paidAt: order.paidAt ?? (isCovered ? now : null) };
}

function paymentStatus(paidAmount: number, amount: number): OrderStatus {
  if (paidAmount < amount) return ORDER_STATUS.PARTIAL;
  if (paidAmount === amount) return ORDER_STATUS.PAID;
  return ORDER_STATUS.OVERPAID;
}
