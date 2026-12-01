import "server-only";

import { Timestamp } from "firebase-admin/firestore";

import { createAdminNotificationInTransaction } from "@/lib/db/admin-notification-repository";
import { getOrderByCodeInTransaction } from "@/lib/db/order-repository";
import {
  createPaymentTransactionInTransaction,
  paymentTransactionExistsInTransaction,
} from "@/lib/db/payment-transaction-repository";
import { getSiteSettings } from "@/lib/db/settings-repository";
import {
  ADMIN_NOTIFICATION_TYPE,
  PAYMENT_TRANSACTION_STATUS,
  type OrderStatus,
  type PaymentTransactionDocument,
} from "@/lib/db/types";
import { getUserByIdInTransaction } from "@/lib/db/user-repository";
import { getAdminDb } from "@/lib/firebase/admin";
import { findOrderCode } from "@/lib/payments/order-code";
import { recordOrderPaymentInTransaction } from "@/lib/payments/record-order-payment";
import { SEPAY_TRANSFER_TYPE, type SepayTransaction } from "@/lib/payments/sepay/parse";

export type PaymentOutcome =
  /** Applied to an order. */
  | { outcome: "matched"; orderCode: string; status: OrderStatus }
  /** Recorded without an order: no code in the memo, or no such order. */
  | { outcome: "unmatched"; orderCode: string | null }
  /** This SePay transaction was already recorded; nothing changed. */
  | { outcome: "duplicate" }
  /** Outgoing transfer; not recorded. */
  | { outcome: "ignored" };

/**
 * Records an incoming SePay transfer and applies it to the order named in its memo, all in one
 * transaction: the SePay id dedups retried webhooks, and notifications are queued only if the
 * payment is committed. Every incoming payment notifies, whatever the resulting order status.
 * Throws on Firestore errors, so the webhook can answer with an error status.
 */
export async function processSepayTransaction(transaction: SepayTransaction): Promise<PaymentOutcome> {
  if (transaction.transferType !== SEPAY_TRANSFER_TYPE.IN) return { outcome: "ignored" };

  const orderCode = findOrderCode(transaction.code) ?? findOrderCode(transaction.content);
  // Read outside the transaction: a settings change racing a payment does not need to be serialized
  const settings = await getSiteSettings();

  return getAdminDb().runTransaction(async (tx): Promise<PaymentOutcome> => {
    // All reads come before any write, as Firestore transactions require
    if (await paymentTransactionExistsInTransaction(tx, transaction.id)) return { outcome: "duplicate" };
    const order = orderCode ? await getOrderByCodeInTransaction(tx, orderCode) : null;
    const user = order ? await getUserByIdInTransaction(tx, order.userId) : null;

    const now = Timestamp.now();
    const record: PaymentTransactionDocument = {
      amount: transaction.amount,
      content: transaction.content,
      code: transaction.code,
      orderCode,
      status: order ? PAYMENT_TRANSACTION_STATUS.MATCHED : PAYMENT_TRANSACTION_STATUS.UNMATCHED,
      transactionDate: transaction.transactionDate ? Timestamp.fromDate(transaction.transactionDate) : now,
      gateway: transaction.gateway,
      accountNumber: transaction.accountNumber,
      referenceCode: transaction.referenceCode,
      createdAt: now,
    };
    createPaymentTransactionInTransaction(tx, transaction.id, record);

    if (!order || !orderCode) {
      console.warn("[sepay] Unmatched transfer", { sepayId: transaction.id, orderCode });
      createAdminNotificationInTransaction(tx, `payment_${transaction.id}`, {
        type: ADMIN_NOTIFICATION_TYPE.PAYMENT_UNMATCHED,
        amount: transaction.amount,
        orderCode,
        orderStatus: null,
        customer: null,
        createdAt: now,
      });
      return { outcome: "unmatched", orderCode };
    }

    // Job ids use the SePay id: one notification per incoming payment
    const status = recordOrderPaymentInTransaction(tx, {
      sepayId: transaction.id,
      amount: transaction.amount,
      orderCode,
      order,
      user,
      settings,
      now,
    });

    // In-app notice for admins; unlike the email and Telegram jobs, it has no on/off setting
    createAdminNotificationInTransaction(tx, `payment_${transaction.id}`, {
      type: ADMIN_NOTIFICATION_TYPE.PAYMENT_RECEIVED,
      amount: transaction.amount,
      orderCode,
      orderStatus: status,
      customer: user?.email ?? null,
      createdAt: now,
    });

    return { outcome: "matched", orderCode, status };
  });
}
