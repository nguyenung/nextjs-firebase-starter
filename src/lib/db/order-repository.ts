import "server-only";

import { FieldValue, Timestamp, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { isAlreadyExistsError } from "@/lib/db/firestore-errors";
import { ORDER_STATUS, type OrderDocument, type OrderStatus } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const ORDERS_COLLECTION = "orders";

export type NewOrder = Pick<OrderDocument, "orderCode" | "userId" | "productCode" | "amount">;

/** Fields a payment may change; `updatedAt` is always set by the repository. */
export type OrderPaymentPatch = Partial<Pick<OrderDocument, "paidAmount" | "status" | "paidAt">>;

function orderRef(orderCode: string) {
  return getAdminDb().collection(ORDERS_COLLECTION).doc(orderCode);
}

/**
 * Creates `orders/{orderCode}` as a pending, unpaid order. Never overwrites: when the code is
 * already taken it returns "already_exists" so the caller can retry with a new code.
 */
export async function createOrder(order: NewOrder): Promise<"created" | "already_exists"> {
  const data: WithFieldValue<OrderDocument> = {
    ...order,
    paidAmount: 0,
    status: ORDER_STATUS.PENDING,
    paidAt: null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  try {
    await orderRef(order.orderCode).create(data);
    return "created";
  } catch (error) {
    if (isAlreadyExistsError(error)) return "already_exists";
    throw error;
  }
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

export type OrderPage = {
  orders: OrderDocument[];
  /** Orders in the period that come before this page; with the page size it gives the page number. */
  offset: number;
  /** Orders in the period, across all pages. */
  total: number;
  /** Pass as `after` to get the next page; null on the last page. */
  nextCursor: string | null;
};

/**
 * One page of all orders, newest first, optionally only those created since a moment. Cursor-based:
 * `after` is the last order code of the previous page, so each page reads only its own documents
 * (an offset would bill the skipped ones). The total and the page position come from count
 * aggregations, billed as one read per 1,000 orders. An unknown cursor starts from the first page.
 */
export async function listOrders({
  limit,
  after,
  since,
}: {
  limit: number;
  after: string | null;
  since: Date | null;
}): Promise<OrderPage> {
  const orders = getAdminDb().collection(ORDERS_COLLECTION);
  const inPeriod = since ? orders.where("createdAt", ">=", Timestamp.fromDate(since)) : orders;
  const cursor = after ? await orderRef(after).get() : null;
  const cursorCreatedAt = cursor?.exists ? (cursor.data() as OrderDocument).createdAt : null;

  let pageQuery = inPeriod.orderBy("createdAt", "desc");
  if (cursor?.exists) pageQuery = pageQuery.startAfter(cursor);

  const [snapshot, total, offset] = await Promise.all([
    // One extra document tells whether a next page exists
    pageQuery.limit(limit + 1).get(),
    inPeriod.count().get(),
    // Orders up to and including the cursor, i.e. those on earlier pages
    cursorCreatedAt ? inPeriod.where("createdAt", ">=", cursorCreatedAt).count().get() : null,
  ]);

  // Only the server writes `orders`, so the stored shape is trusted
  const page = snapshot.docs.slice(0, limit).map((doc) => doc.data() as OrderDocument);
  return {
    orders: page,
    offset: offset?.data().count ?? 0,
    total: total.data().count,
    nextCursor: snapshot.size > limit ? page[page.length - 1].orderCode : null,
  };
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

/** Updates an existing order inside a transaction; fails the transaction if it does not exist. */
export function updateOrderInTransaction(tx: Transaction, orderCode: string, patch: OrderPaymentPatch): void {
  tx.update(orderRef(orderCode), { ...patch, updatedAt: FieldValue.serverTimestamp() });
}
