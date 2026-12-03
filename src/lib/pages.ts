import "server-only";

import { cacheTag } from "next/cache";

import { getPage, isValidPageSlug } from "@/lib/db/page-repository";
import { getRichTextImages, MEDIA_CACHE_TAG } from "@/lib/media/images";
import type { RichTextDocument, RichTextImage } from "@/lib/rich-text/extensions";

/** Cache tag of one published page; expire it after saving or deleting that page. */
export function pageCacheTag(slug: string): string {
  return `page:${slug}`;
}

/** What the public page shows: plain values, since cached output must be serializable. */
export type PublishedPage = {
  slug: string;
  title: string;
  description: string;
  content: RichTextDocument;
  /** The library images the content shows, by media id. */
  images: Record<string, RichTextImage>;
};

/**
 * A published page for `/{slug}`, or null for a draft, a missing page or an invalid slug.
 * Cached per slug until an admin action expires its tag.
 */
export async function getPublishedPage(slug: string): Promise<PublishedPage | null> {
  "use cache";
  cacheTag(pageCacheTag(slug), MEDIA_CACHE_TAG);

  if (!isValidPageSlug(slug)) return null;
  const page = await getPage(slug);
  if (!page?.published) return null;
  // Stored only after validateRichText, so it parses to a checked document
  return {
    slug,
    title: page.title,
    description: page.description,
    content: JSON.parse(page.content) as RichTextDocument,
    images: await getRichTextImages(page.mediaIds ?? []),
  };
}
