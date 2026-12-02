import "server-only";

import { notFound } from "next/navigation";

import { requireUser } from "@/lib/auth/guards";
import { getOrderByCode } from "@/lib/db/order-repository";
import { ORDER_STATUS, type OrderDocument, type OrderStatus } from "@/lib/db/types";
import { OVERPAYMENT_TOLERANCE } from "@/lib/payments/apply-payment";

/**
 * The signed-in user's order, or a 404. Someone else's order also 404s, so the page does not
 * reveal which order codes exist.
 */
export async function getOwnOrder(orderCode: string): Promise<OrderDocument> {
  const user = await requireUser();
  const order = await getOrderByCode(orderCode);
  if (!order || order.userId !== user.id) notFound();
  return order;
}

/** Paid in full, possibly more. */
export function isPaid(status: OrderStatus): boolean {
  return status === ORDER_STATUS.PAID || status === ORDER_STATUS.OVERPAID;
}

/**
 * What a customer paid beyond the order amount, or null when they did not. `refundable` is false
 * within OVERPAYMENT_TOLERANCE: a rounded-up transfer the site keeps, so pages must not promise a
 * refund for it.
 */
export function getOverpayment(order: Pick<OrderDocument, "amount" | "paidAmount">): {
  amount: number;
  refundable: boolean;
} | null {
  const amount = order.paidAmount - order.amount;
  return amount > 0 ? { amount, refundable: amount > OVERPAYMENT_TOLERANCE } : null;
}

export function orderDetailPath(orderCode: string): string {
  return `/account/orders/${orderCode}`;
}

export function paymentPath(orderCode: string): string {
  return `/payment/${orderCode}`;
}

export function successPath(orderCode: string): string {
  return `/payment/${orderCode}/success`;
}

export function adminOrderPath(orderCode: string): string {
  return `/admin/orders/${orderCode}`;
}
