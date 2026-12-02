import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { listActiveProducts } from "@/lib/db/product-repository";

/** Cache tag of the home page product list; revalidate it after saving a product. */
export const PRODUCTS_CACHE_TAG = "products";

/** What the home page shows of a product: plain values, since cached output must be serializable. */
export type StorefrontProduct = {
  code: string;
  name: string;
  description: string;
  price: number;
};

/**
 * Products on sale for the home page, cached so the page stays prerendered: `next build` runs this
 * against Firestore (the emulator locally and in CI). For display only; checkout reads the product
 * directly, so a stale entry can never sell at a stale price.
 */
export async function listStorefrontProducts(): Promise<StorefrontProduct[]> {
  "use cache";
  cacheTag(PRODUCTS_CACHE_TAG);
  cacheLife("hours");

  const products = await listActiveProducts();
  return products.map(({ code, name, description, price }) => ({ code, name, description, price }));
}
