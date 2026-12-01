import "server-only";

import type { Timestamp, Transaction } from "firebase-admin/firestore";

import { updateOrderInTransaction } from "@/lib/db/order-repository";
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_TEMPLATE,
  type OrderDocument,
  type OrderStatus,
  type SiteSettings,
  type UserDocument,
} from "@/lib/db/types";
import { enqueueNotification } from "@/lib/notifications/outbox";
import { applyPayment } from "@/lib/payments/apply-payment";

export type OrderPayment = {
  /** SePay id of the transfer; names the notification jobs, so one transfer notifies once. */
  sepayId: string;
  amount: number;
  orderCode: string;
  order: OrderDocument;
  /** The order's customer, read in the same transaction; null when the document is missing. */
  user: UserDocument | null;
  settings: SiteSettings;
  now: Timestamp;
};

/**
 * Applies a transfer to an order inside the caller's transaction and queues the customer email and
 * the admin Telegram message, each when its setting is on. Shared by the webhook and by an admin
 * attaching an unmatched transfer, so both treat money the same way. Returns the new order status.
 */
export function recordOrderPaymentInTransaction(
  tx: Transaction,
  { sepayId, amount, orderCode, order, user, settings, now }: OrderPayment,
): OrderStatus {
  const patch = applyPayment(order, amount, now);
  updateOrderInTransaction(tx, orderCode, patch);

  if (settings.sendUserPaymentEmail && user?.email) {
    enqueueNotification(tx, {
      id: `${NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED}_${sepayId}`,
      channel: NOTIFICATION_CHANNEL.EMAIL,
      template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
      to: user.email,
      data: { orderCode, amount, ...(user.name ? { name: user.name } : {}) },
    });
  }
  if (settings.sendAdminPaymentMessage) {
    enqueueNotification(tx, {
      id: `${NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED}_${sepayId}`,
      channel: NOTIFICATION_CHANNEL.MESSAGE,
      template: NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED,
      to: null,
      data: { orderCode, amount, status: patch.status, ...(user?.email ? { customer: user.email } : {}) },
    });
  }
  return patch.status;
}
