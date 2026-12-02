import "server-only";

import { FieldValue, Timestamp, type Query, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { isAlreadyExistsError } from "@/lib/db/firestore-errors";
import { fetchPageByCreatedAt, type Page } from "@/lib/db/pagination";
import { ORDER_STATUS, type OrderDocument, type OrderStatus } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const ORDERS_COLLECTION = "orders";

export type NewOrder = Pick<OrderDocument, "orderCode" | "userId" | "productCode" | "amount"> & {
  productName: string;
  listPrice: number;
  productDiscount: number;
  promoCode: string | null;
  promoDiscount: number;
};

/** Fields a payment may change; `updatedAt` is always set by the repository. */
export type OrderPaymentPatch = Partial<Pick<OrderDocument, "paidAmount" | "status" | "paidAt" | "needsAttention">>;

function orderRef(orderCode: string) {
  return getAdminDb().collection(ORDERS_COLLECTION).doc(orderCode);
}

/**
 * Creates `orders/{orderCode}` as a pending, unpaid order. Never overwrites: when the code is
 * already taken it returns "already_exists" so the caller can retry with a new code.
 */
export async function createOrder(order: NewOrder): Promise<"created" | "already_exists"> {
  try {
    await orderRef(order.orderCode).create(newOrderData(order));
    return "created";
  } catch (error) {
    if (isAlreadyExistsError(error)) return "already_exists";
    throw error;
  }
}

/**
 * Creates `orders/{orderCode}` inside a transaction. `create` fails the commit if the code is
 * taken, so read it with getOrderByCodeInTransaction first and pick another code when it exists.
 */
export function createOrderInTransaction(tx: Transaction, order: NewOrder): void {
  tx.create(orderRef(order.orderCode), newOrderData(order));
}

function newOrderData(order: NewOrder): WithFieldValue<OrderDocument> {
  return {
    ...order,
    paidAmount: 0,
    status: ORDER_STATUS.PENDING,
    paidAt: null,
    needsAttention: false,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
}

export async function getOrderByCode(orderCode: string): Promise<OrderDocument | null> {
  const snapshot = await orderRef(orderCode).get();
  // Only the server writes `orders`, so the stored shape is trusted
  return snapshot.exists ? (snapshot.data() as OrderDocument) : null;
}

/** The user's most recent orders, newest first. Needs the `orders (userId, createdAt desc)` index. */
export async function listOrdersByUser(userId: string, limit: number): Promise<OrderDocument[]> {
  const snapshot = await getAdminDb()
    .collection(ORDERS_COLLECTION)
    .where("userId", "==", userId)
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();
  // Only the server writes `orders`, so the stored shape is trusted
  return snapshot.docs.map((doc) => doc.data() as OrderDocument);
}

/**
 * One page of all orders, newest first, optionally only those created since a moment.
 * See fetchPageByCreatedAt for the cursor and counts; the cursor is an order code.
 */
export async function listOrders({
  limit,
  after,
  since,
  needsAttention = false,
}: {
  limit: number;
  after: string | null;
  since: Date | null;
  /** Only orders an admin still has to look at; needs the `orders (needsAttention, createdAt)` indexes. */
  needsAttention?: boolean;
}): Promise<Page<OrderDocument>> {
  const orders = getAdminDb().collection(ORDERS_COLLECTION);
  let query: Query = orders;
  if (needsAttention) query = query.where("needsAttention", "==", true);
  if (since) query = query.where("createdAt", ">=", Timestamp.fromDate(since));
  return fetchPageByCreatedAt<OrderDocument>(orders, query, { limit, after });
}

/** Orders an admin still has to look at, whenever they were created: open work does not expire. */
export async function countOrdersNeedingAttention(): Promise<number> {
  const snapshot = await getAdminDb().collection(ORDERS_COLLECTION).where("needsAttention", "==", true).count().get();
  return snapshot.data().count;
}

/**
 * Number of orders in each status, optionally only those created since a moment. Uses Firestore
 * aggregation queries: nothing is downloaded, and each is billed as one read per 1,000 documents.
 * With `since`, needs the `orders (status, createdAt)` index.
 */
export async function countOrdersByStatus(since: Date | null): Promise<Record<OrderStatus, number>> {
  const statuses = Object.values(ORDER_STATUS);
  const counts = await Promise.all(
    statuses.map((status) => {
      const query = getAdminDb().collection(ORDERS_COLLECTION).where("status", "==", status);
      return (since ? query.where("createdAt", ">=", Timestamp.fromDate(since)) : query).count().get();
    }),
  );
  return Object.fromEntries(statuses.map((status, i) => [status, counts[i].data().count])) as Record<
    OrderStatus,
    number
  >;
}

export async function getOrderByCodeInTransaction(
  tx: Transaction,
  orderCode: string,
): Promise<OrderDocument | null> {
  const snapshot = await tx.get(orderRef(orderCode));
  // Only the server writes `orders`, so the stored shape is trusted
  return snapshot.exists ? (snapshot.data() as OrderDocument) : null;
}

/** Clears `needsAttention` inside a transaction; the caller records why in a resolution note. */
export function markOrderHandledInTransaction(tx: Transaction, orderCode: string): void {
  tx.update(orderRef(orderCode), { needsAttention: false, updatedAt: FieldValue.serverTimestamp() });
}

/** Updates an existing order inside a transaction; fails the transaction if it does not exist. */
export function updateOrderInTransaction(tx: Transaction, orderCode: string, patch: OrderPaymentPatch): void {
  tx.update(orderRef(orderCode), { ...patch, updatedAt: FieldValue.serverTimestamp() });
}
