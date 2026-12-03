import "server-only";

import { FieldValue, Timestamp, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { isAlreadyExistsError, isNotFoundError } from "@/lib/db/firestore-errors";
import {
  PRODUCT_CODE_MAX_LENGTH,
  PRODUCT_CODE_PATTERN,
  type ProductDiscount,
  type ProductDocument,
} from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const PRODUCTS_COLLECTION = "products";

export type Product = ProductDocument & { code: string };

/** A discount as callers give it: plain dates, stored as Timestamps. */
export type ProductDiscountInput = Omit<ProductDiscount, "startsAt" | "endsAt"> & {
  startsAt: Date | null;
  endsAt: Date | null;
};

/** Fields an admin edits; timestamps are set by the repository and the code never changes. */
export type ProductFields = Pick<ProductDocument, "name" | "description" | "price" | "active" | "sortOrder"> & {
  discount: ProductDiscountInput | null;
  /** `media` ids, cover first; the caller checks they exist. */
  imageIds: string[];
};

function toStoredDiscount(discount: ProductDiscountInput | null): ProductDiscount | null {
  if (!discount) return null;
  return {
    type: discount.type,
    value: discount.value,
    startsAt: discount.startsAt ? Timestamp.fromDate(discount.startsAt) : null,
    endsAt: discount.endsAt ? Timestamp.fromDate(discount.endsAt) : null,
  };
}

function productsCollection() {
  return getAdminDb().collection(PRODUCTS_COLLECTION);
}

export function isValidProductCode(code: string): boolean {
  return code.length <= PRODUCT_CODE_MAX_LENGTH && PRODUCT_CODE_PATTERN.test(code);
}

/**
 * The product with this code, active or not; callers that sell it must check `active`. A code
 * that cannot be a product id (e.g. one containing `/`, which Firestore reads as a path) returns
 * null without a read, so raw user input is safe to pass.
 */
export async function getProduct(code: string): Promise<Product | null> {
  if (!isValidProductCode(code)) return null;
  const snapshot = await productsCollection().doc(code).get();
  // Only the server writes `products`, so the stored shape is trusted
  return snapshot.exists ? { code: snapshot.id, ...(snapshot.data() as ProductDocument) } : null;
}

/** Products on sale, by `sortOrder`. Needs the `products (active, sortOrder)` index. */
export async function listActiveProducts(): Promise<Product[]> {
  const snapshot = await productsCollection()
    .where("active", "==", true)
    .orderBy("sortOrder")
    .get();
  // Only the server writes `products`, so the stored shape is trusted
  return snapshot.docs.map((doc) => ({ code: doc.id, ...(doc.data() as ProductDocument) }));
}

/** Every product, hidden ones included, by `sortOrder`: the admin list. */
export async function listProducts(): Promise<Product[]> {
  const snapshot = await productsCollection().orderBy("sortOrder").get();
  // Only the server writes `products`, so the stored shape is trusted
  return snapshot.docs.map((doc) => ({ code: doc.id, ...(doc.data() as ProductDocument) }));
}

/**
 * Creates `products/{code}`. Never overwrites: orders reference products by code, so a taken code
 * returns "already_exists" instead of replacing that product. The caller validates the code.
 */
export async function createProduct(code: string, fields: ProductFields): Promise<"created" | "already_exists"> {
  const data: WithFieldValue<ProductDocument> = {
    ...fields,
    discount: toStoredDiscount(fields.discount),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  try {
    await productsCollection().doc(code).create(data);
    return "created";
  } catch (error) {
    if (isAlreadyExistsError(error)) return "already_exists";
    throw error;
  }
}

/**
 * Merges the given fields into an existing product; returns "not_found" instead of creating one,
 * also for a code that cannot be a product id.
 */
export async function updateProduct(code: string, patch: Partial<ProductFields>): Promise<"updated" | "not_found"> {
  if (!isValidProductCode(code)) return "not_found";
  const { discount, ...rest } = patch;
  const data: Record<string, unknown> = { ...rest, updatedAt: FieldValue.serverTimestamp() };
  // `discount` is replaced as a whole (null clears it), never merged field by field
  if (discount !== undefined) data.discount = toStoredDiscount(discount);
  try {
    await productsCollection().doc(code).update(data);
    return "updated";
  } catch (error) {
    if (isNotFoundError(error)) return "not_found";
    throw error;
  }
}

/**
 * Products, hidden ones included, whose images include this media, read inside `tx` so a delete
 * can refuse while the media is in use. Uses the automatic single-field index on `imageIds`.
 */
export async function listProductsUsingMediaInTransaction(tx: Transaction, mediaId: string): Promise<Product[]> {
  const snapshot = await tx.get(productsCollection().where("imageIds", "array-contains", mediaId));
  // Only the server writes `products`, so the stored shape is trusted
  return snapshot.docs.map((doc) => ({ code: doc.id, ...(doc.data() as ProductDocument) }));
}
