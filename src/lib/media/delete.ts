import "server-only";

import { deleteMediaInTransaction, getMediaInTransaction } from "@/lib/db/media-repository";
import { listProductsUsingMediaInTransaction } from "@/lib/db/product-repository";
import { getAdminDb } from "@/lib/firebase/admin";
import type { StorageProvider } from "@/lib/storage/provider";

export type DeleteMediaResult =
  | { ok: true }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "in_use"; productNames: string[] };

/**
 * Deletes media that no product uses: the check and the delete share one transaction, so a product
 * read in it cannot end up pointing at deleted media. The file goes after the document; if that
 * fails the file is only orphaned (harmless, and logged), never shown broken.
 */
export async function deleteUnusedMedia(storage: StorageProvider, id: string): Promise<DeleteMediaResult> {
  const result = await getAdminDb().runTransaction(
    async (tx): Promise<DeleteMediaResult & { key?: string }> => {
      const media = await getMediaInTransaction(tx, id);
      if (!media) return { ok: false, reason: "not_found" };
      const products = await listProductsUsingMediaInTransaction(tx, id);
      if (products.length > 0) return { ok: false, reason: "in_use", productNames: products.map((p) => p.name) };
      deleteMediaInTransaction(tx, id);
      return { ok: true, key: media.key };
    },
  );
  if (!result.ok) return result;

  try {
    if (result.key) await storage.deleteObject(result.key);
  } catch (error) {
    console.error(`[media] Deleted media ${id} but not its file ${result.key}:`, error);
  }
  return { ok: true };
}
