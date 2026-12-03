import "server-only";

import { getMediaByIds, type Media } from "@/lib/db/media-repository";
import type { MediaItem } from "@/lib/media/types";
import type { RichTextImage } from "@/lib/rich-text/extensions";
import type { StorageProvider } from "@/lib/storage/provider";
import { getStorageProvider } from "@/lib/storage";

/**
 * Cache tag of everything public that shows library images (product images, page images).
 * Expire it when an image's alt text changes.
 */
export const MEDIA_CACHE_TAG = "media";

export function toMediaItem(media: Media, storage: StorageProvider): MediaItem {
  return { id: media.id, url: storage.publicUrl(media.key), width: media.width, height: media.height, alt: media.alt };
}

/**
 * The images with these ids, in that order, ready to show. Media deleted since it was chosen is
 * left out. Without storage configured there is no public URL to build, so no images are shown.
 */
export async function getMediaItems(ids: readonly string[]): Promise<MediaItem[]> {
  const storage = getStorageProvider();
  if (!storage || ids.length === 0) return [];
  return (await getMediaByIds(ids)).map((media) => toMediaItem(media, storage));
}

/** Each product's cover (its first image) by product code, read in one batch; products without one are absent. */
export async function getCoverImages(
  products: readonly { code: string; imageIds?: string[] }[],
): Promise<Map<string, MediaItem>> {
  const images = new Map(
    (await getMediaItems(products.flatMap((product) => product.imageIds?.slice(0, 1) ?? []))).map((image) => [
      image.id,
      image,
    ]),
  );
  const covers = new Map<string, MediaItem>();
  for (const product of products) {
    const cover = product.imageIds?.[0] && images.get(product.imageIds[0]);
    if (cover) covers.set(product.code, cover);
  }
  return covers;
}

/** Images by id, for rich text (see RichText). */
export async function getRichTextImages(ids: readonly string[]): Promise<Record<string, RichTextImage>> {
  const items = await getMediaItems(ids);
  return Object.fromEntries(items.map(({ id, url, alt, width, height }) => [id, { url, alt, width, height }]));
}
