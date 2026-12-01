import "server-only";

import { Timestamp } from "firebase-admin/firestore";

import { addOrderNoteInTransaction } from "@/lib/db/order-note-repository";
import { getOrderByCodeInTransaction } from "@/lib/db/order-repository";
import {
  getPaymentTransactionInTransaction,
  resolvePaymentTransactionInTransaction,
} from "@/lib/db/payment-transaction-repository";
import { getSiteSettings } from "@/lib/db/settings-repository";
import { ORDER_NOTE_KIND, PAYMENT_TRANSACTION_STATUS, type OrderStatus } from "@/lib/db/types";
import { getUserByIdInTransaction } from "@/lib/db/user-repository";
import { getAdminDb } from "@/lib/firebase/admin";
import { formatVnd } from "@/lib/format";
import { recordOrderPaymentInTransaction } from "@/lib/payments/record-order-payment";

export type Resolver = { id: string; email: string | null };

type NotResolvable = { outcome: "transaction_not_found" } | { outcome: "not_unmatched" };

export type AttachOutcome = { outcome: "attached"; status: OrderStatus } | { outcome: "order_not_found" } | NotResolvable;

/**
 * Applies an unmatched transfer to an order an admin picked, exactly as if the webhook had matched
 * it (same order update and notifications), and records who did it. One transaction re-checks that
 * the transfer is still unmatched, so it can never be applied twice.
 */
export async function attachTransactionToOrder({
  sepayId,
  orderCode,
  note,
  admin,
}: {
  sepayId: string;
  orderCode: string;
  note: string | null;
  admin: Resolver;
}): Promise<AttachOutcome> {
  const settings = await getSiteSettings();

  return getAdminDb().runTransaction(async (tx): Promise<AttachOutcome> => {
    // All reads come before any write, as Firestore transactions require
    const transfer = await getPaymentTransactionInTransaction(tx, sepayId);
    if (!transfer) return { outcome: "transaction_not_found" };
    if (transfer.status !== PAYMENT_TRANSACTION_STATUS.UNMATCHED) return { outcome: "not_unmatched" };
    const order = await getOrderByCodeInTransaction(tx, orderCode);
    if (!order) return { outcome: "order_not_found" };
    const user = await getUserByIdInTransaction(tx, order.userId);

    const now = Timestamp.now();
    const status = recordOrderPaymentInTransaction(tx, {
      sepayId,
      amount: transfer.amount,
      orderCode,
      order,
      user,
      settings,
      now,
    });
    resolvePaymentTransactionInTransaction(tx, sepayId, {
      status: PAYMENT_TRANSACTION_STATUS.MATCHED,
      orderCode,
      resolution: { byId: admin.id, byEmail: admin.email, at: now, note },
    });
    // Leaves a trace on the order too, since its money changed by hand
    addOrderNoteInTransaction(tx, orderCode, {
      kind: ORDER_NOTE_KIND.NOTE,
      text: [`Gắn thủ công giao dịch SePay #${sepayId} (${formatVnd(transfer.amount)}).`, note].filter(Boolean).join(" "),
      authorId: admin.id,
      authorEmail: admin.email,
    });
    return { outcome: "attached", status };
  });
}

export type IgnoreOutcome = { outcome: "ignored" } | NotResolvable;

/** Settles an unmatched transfer that belongs to no order; the note says why (e.g. refunded). */
export async function ignoreTransaction({
  sepayId,
  note,
  admin,
}: {
  sepayId: string;
  note: string;
  admin: Resolver;
}): Promise<IgnoreOutcome> {
  return getAdminDb().runTransaction(async (tx): Promise<IgnoreOutcome> => {
    const transfer = await getPaymentTransactionInTransaction(tx, sepayId);
    if (!transfer) return { outcome: "transaction_not_found" };
    if (transfer.status !== PAYMENT_TRANSACTION_STATUS.UNMATCHED) return { outcome: "not_unmatched" };

    resolvePaymentTransactionInTransaction(tx, sepayId, {
      status: PAYMENT_TRANSACTION_STATUS.IGNORED,
      orderCode: transfer.orderCode,
      resolution: { byId: admin.id, byEmail: admin.email, at: Timestamp.now(), note },
    });
    return { outcome: "ignored" };
  });
}
