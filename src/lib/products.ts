import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { listActiveProducts } from "@/lib/db/product-repository";
import { getMediaItems, MEDIA_CACHE_TAG } from "@/lib/media/images";
import { getEffectivePrice } from "@/lib/pricing";

/** Cache tag of the home page product list; revalidate it after saving a product. */
export const PRODUCTS_CACHE_TAG = "products";

/** What the home page shows of a product: plain values, since cached output must be serializable. */
export type StorefrontProduct = {
  code: string;
  name: string;
  description: string;
  listPrice: number;
  /** Selling price when the cache entry was made; equals `listPrice` without a discount. */
  price: number;
  /** Set for a percentage discount in effect, for the badge. */
  percentOff: number | null;
  /** Images in display order, cover first; empty without images (or without storage configured). */
  images: { id: string; url: string; alt: string }[];
};

/**
 * Products on sale for the home page, priced at the time the entry is made, and cached so the page
 * stays prerendered: `next build` runs this against Firestore (the emulator locally and in CI).
 * The short lifetime lets a discount's start or end show within minutes without an admin save.
 * For display only; checkout prices the product again, so a stale entry never sells at a stale price.
 */
export async function listStorefrontProducts(): Promise<StorefrontProduct[]> {
  "use cache";
  cacheTag(PRODUCTS_CACHE_TAG, MEDIA_CACHE_TAG);
  cacheLife("minutes");

  const now = new Date();
  const products = await listActiveProducts();
  // Every product's images in one batch; admin actions that change images or alt text expire this tag
  const images = new Map(
    (await getMediaItems(products.flatMap((product) => product.imageIds ?? []))).map((image) => [image.id, image]),
  );
  return products.map((product) => {
    const { listPrice, price, percentOff } = getEffectivePrice(product, now);
    return {
      code: product.code,
      name: product.name,
      description: product.description,
      listPrice,
      price,
      percentOff,
      images: (product.imageIds ?? []).flatMap((id) => {
        const image = images.get(id);
        // Empty alt text falls back to the product name
        return image ? [{ id, url: image.url, alt: image.alt || product.name }] : [];
      }),
    };
  });
}
