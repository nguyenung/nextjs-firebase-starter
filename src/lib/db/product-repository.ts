import "server-only";

import { PRODUCT_CODE_MAX_LENGTH, PRODUCT_CODE_PATTERN, type ProductDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const PRODUCTS_COLLECTION = "products";

export type Product = ProductDocument & { code: string };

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
  const snapshot = await getAdminDb().collection(PRODUCTS_COLLECTION).doc(code).get();
  // Only the server writes `products`, so the stored shape is trusted
  return snapshot.exists ? { code: snapshot.id, ...(snapshot.data() as ProductDocument) } : null;
}

/** Products on sale, by `sortOrder`. Needs the `products (active, sortOrder)` index. */
export async function listActiveProducts(): Promise<Product[]> {
  const snapshot = await getAdminDb()
    .collection(PRODUCTS_COLLECTION)
    .where("active", "==", true)
    .orderBy("sortOrder")
    .get();
  // Only the server writes `products`, so the stored shape is trusted
  return snapshot.docs.map((doc) => ({ code: doc.id, ...(doc.data() as ProductDocument) }));
}
