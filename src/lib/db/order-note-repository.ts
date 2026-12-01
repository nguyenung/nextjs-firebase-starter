import "server-only";

import { FieldValue, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import type { OrderNoteDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const ORDERS_COLLECTION = "orders";
const NOTES_SUBCOLLECTION = "notes";

export type NewOrderNote = Omit<OrderNoteDocument, "createdAt">;
export type OrderNote = OrderNoteDocument & { id: string };

// A subcollection: the default-deny rules keep it from the customer, who may read only the order itself
function notesCollection(orderCode: string) {
  return getAdminDb().collection(ORDERS_COLLECTION).doc(orderCode).collection(NOTES_SUBCOLLECTION);
}

function withCreatedAt(note: NewOrderNote): WithFieldValue<OrderNoteDocument> {
  return { ...note, createdAt: FieldValue.serverTimestamp() };
}

export async function addOrderNote(orderCode: string, note: NewOrderNote): Promise<void> {
  await notesCollection(orderCode).add(withCreatedAt(note));
}

export function addOrderNoteInTransaction(tx: Transaction, orderCode: string, note: NewOrderNote): void {
  tx.create(notesCollection(orderCode).doc(), withCreatedAt(note));
}

/** All notes on an order, oldest first. */
export async function listOrderNotes(orderCode: string): Promise<OrderNote[]> {
  const snapshot = await notesCollection(orderCode).orderBy("createdAt", "asc").get();
  // Only the server writes notes, so the stored shape is trusted
  return snapshot.docs.map((doc) => ({ ...(doc.data() as OrderNoteDocument), id: doc.id }));
}
