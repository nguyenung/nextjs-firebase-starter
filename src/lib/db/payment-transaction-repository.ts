import "server-only";

import { AggregateField, Timestamp, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import {
  PAYMENT_TRANSACTION_STATUS,
  type PaymentTransactionDocument,
  type PaymentTransactionStatus,
} from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const PAYMENT_TRANSACTIONS_COLLECTION = "paymentTransactions";

function paymentTransactionRef(sepayId: string) {
  return getAdminDb().collection(PAYMENT_TRANSACTIONS_COLLECTION).doc(sepayId);
}

export async function paymentTransactionExistsInTransaction(tx: Transaction, sepayId: string): Promise<boolean> {
  return (await tx.get(paymentTransactionRef(sepayId))).exists;
}

/** Records `paymentTransactions/{sepayId}`; the transaction fails if it already exists. */
export function createPaymentTransactionInTransaction(
  tx: Transaction,
  sepayId: string,
  transaction: WithFieldValue<PaymentTransactionDocument>,
): void {
  tx.create(paymentTransactionRef(sepayId), transaction);
}

function transactionsWithStatus(status: PaymentTransactionStatus, since: Date | null) {
  const query = getAdminDb().collection(PAYMENT_TRANSACTIONS_COLLECTION).where("status", "==", status);
  // With `since`, needs the `paymentTransactions (status, createdAt)` index
  return since ? query.where("createdAt", ">=", Timestamp.fromDate(since)) : query;
}

/** VND applied to orders (including overpayments), optionally only what arrived since a moment. */
export async function sumMatchedPaymentAmount(since: Date | null): Promise<number> {
  const snapshot = await transactionsWithStatus(PAYMENT_TRANSACTION_STATUS.MATCHED, since)
    .aggregate({ total: AggregateField.sum("amount") })
    .get();
  return snapshot.data().total;
}

/** Transfers that could not be matched to an order and need an admin to reconcile them. */
export async function countUnmatchedPaymentTransactions(since: Date | null): Promise<number> {
  const snapshot = await transactionsWithStatus(PAYMENT_TRANSACTION_STATUS.UNMATCHED, since).count().get();
  return snapshot.data().count;
}

export type PaymentTransaction = PaymentTransactionDocument & {
  /** SePay transaction id. */
  id: string;
};

/**
 * Transfers matched to an order, oldest first. An order has only a few, so they are sorted here
 * rather than by Firestore, which keeps the query on the automatic single-field index.
 */
export async function listPaymentTransactionsByOrder(orderCode: string): Promise<PaymentTransaction[]> {
  const snapshot = await getAdminDb()
    .collection(PAYMENT_TRANSACTIONS_COLLECTION)
    .where("orderCode", "==", orderCode)
    .get();
  // Only the server writes `paymentTransactions`, so the stored shape is trusted
  return snapshot.docs
    .map((doc) => ({ ...(doc.data() as PaymentTransactionDocument), id: doc.id }))
    .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis());
}
