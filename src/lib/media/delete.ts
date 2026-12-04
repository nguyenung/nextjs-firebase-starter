import "server-only";

import { isMediaInHomeBannerInTransaction } from "@/lib/db/home-banner-repository";
import { deleteMediaInTransaction, getMediaInTransaction } from "@/lib/db/media-repository";
import { listPagesUsingMediaInTransaction } from "@/lib/db/page-repository";
import { listProductsUsingMediaInTransaction } from "@/lib/db/product-repository";
import { getAdminDb } from "@/lib/firebase/admin";
import type { StorageProvider } from "@/lib/storage/provider";

export type DeleteMediaResult =
  | { ok: true }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "in_use"; usedBy: string[] };

/**
 * Deletes media that no product, no page (drafts included) and not the home banner uses: the check
 * and the delete share one transaction, so nothing read in it can end up pointing at deleted media. The file goes after the document; if that
 * fails the file is only orphaned (harmless, and logged), never shown broken.
 */
export async function deleteUnusedMedia(storage: StorageProvider, id: string): Promise<DeleteMediaResult> {
  const result = await getAdminDb().runTransaction(
    async (tx): Promise<DeleteMediaResult & { key?: string }> => {
      const media = await getMediaInTransaction(tx, id);
      if (!media) return { ok: false, reason: "not_found" };
      const [products, pages, inBanner] = await Promise.all([
        listProductsUsingMediaInTransaction(tx, id),
        listPagesUsingMediaInTransaction(tx, id),
        isMediaInHomeBannerInTransaction(tx, id),
      ]);
      const usedBy = [
        ...products.map((product) => `gói ${product.name}`),
        ...pages.map((page) => `trang ${page.title}`),
        ...(inBanner ? ["banner trang chủ"] : []),
      ];
      if (usedBy.length > 0) return { ok: false, reason: "in_use", usedBy };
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
