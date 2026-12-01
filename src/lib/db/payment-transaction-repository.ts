import "server-only";

import { AggregateField, Timestamp, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { fetchPageByCreatedAt, type Page } from "@/lib/db/pagination";
import {
  PAYMENT_TRANSACTION_STATUS,
  type PaymentResolution,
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

export async function getPaymentTransaction(sepayId: string): Promise<PaymentTransaction | null> {
  const snapshot = await paymentTransactionRef(sepayId).get();
  // Only the server writes `paymentTransactions`, so the stored shape is trusted
  return snapshot.exists ? { ...(snapshot.data() as PaymentTransactionDocument), id: snapshot.id } : null;
}

export async function getPaymentTransactionInTransaction(
  tx: Transaction,
  sepayId: string,
): Promise<PaymentTransaction | null> {
  const snapshot = await tx.get(paymentTransactionRef(sepayId));
  // Only the server writes `paymentTransactions`, so the stored shape is trusted
  return snapshot.exists ? { ...(snapshot.data() as PaymentTransactionDocument), id: snapshot.id } : null;
}

/** Records how an admin settled an unmatched transfer; fails the transaction if it does not exist. */
export function resolvePaymentTransactionInTransaction(
  tx: Transaction,
  sepayId: string,
  patch: { status: PaymentTransactionStatus; orderCode: string | null; resolution: PaymentResolution },
): void {
  tx.update(paymentTransactionRef(sepayId), patch);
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

/**
 * Transfers that could not be matched to an order and still wait for an admin, whenever they
 * arrived: open work does not expire with a time range.
 */
export async function countUnmatchedPaymentTransactions(): Promise<number> {
  const snapshot = await transactionsWithStatus(PAYMENT_TRANSACTION_STATUS.UNMATCHED, null).count().get();
  return snapshot.data().count;
}

/**
 * One page of transfers, newest first by arrival, optionally only those still unmatched. See
 * fetchPageByCreatedAt; the cursor is a SePay id. The unmatched filter needs the
 * `paymentTransactions (status, createdAt)` indexes.
 */
export async function listPaymentTransactions({
  limit,
  after,
  unmatchedOnly,
}: {
  limit: number;
  after: string | null;
  unmatchedOnly: boolean;
}): Promise<Page<PaymentTransactionDocument>> {
  const transactions = getAdminDb().collection(PAYMENT_TRANSACTIONS_COLLECTION);
  const query = unmatchedOnly ? transactions.where("status", "==", PAYMENT_TRANSACTION_STATUS.UNMATCHED) : transactions;
  return fetchPageByCreatedAt<PaymentTransactionDocument>(transactions, query, { limit, after });
}

export type PaymentTransaction = PaymentTransactionDocument & {
  /** SePay transaction id. */
  id: string;
};

/**
 * Transfers applied to an order, oldest first. An order has only a few, so they are sorted here
 * rather than by Firestore, which keeps the query on the automatic single-field index.
 */
export async function listPaymentTransactionsByOrder(orderCode: string): Promise<PaymentTransaction[]> {
  const snapshot = await getAdminDb()
    .collection(PAYMENT_TRANSACTIONS_COLLECTION)
    .where("orderCode", "==", orderCode)
    .get();
  // Only the server writes `paymentTransactions`, so the stored shape is trusted
  return (
    snapshot.docs
      .map((doc) => ({ ...(doc.data() as PaymentTransactionDocument), id: doc.id }))
      // An unmatched or ignored transfer may carry a code it was never applied to
      .filter((transaction) => transaction.status === PAYMENT_TRANSACTION_STATUS.MATCHED)
      .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis())
  );
}
