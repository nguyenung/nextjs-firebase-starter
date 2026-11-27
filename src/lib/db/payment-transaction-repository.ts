import "server-only";

import type { Transaction, WithFieldValue } from "firebase-admin/firestore";

import type { PaymentTransactionDocument } from "@/lib/db/types";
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
