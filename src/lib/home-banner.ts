import "server-only";

import { cacheTag } from "next/cache";

import { getHomeBanner } from "@/lib/db/home-banner-repository";
import { getMediaItems, MEDIA_CACHE_TAG } from "@/lib/media/images";

/** Cache tag of the home banner; expire it after saving the banner. */
export const HOME_BANNER_CACHE_TAG = "homeBanner";

/** A slide as the home page shows it: plain values, since cached output must be serializable. */
export type PublicBannerSlide = {
  id: string;
  image: { url: string; alt: string; width: number | null; height: number | null };
  title: string | null;
  description: string | null;
  linkUrl: string | null;
  linkLabel: string | null;
};

/**
 * The banner's slides with their images, cached so the home page stays prerendered; none while the
 * banner is switched off. A slide whose image is gone (or without storage configured) is left out.
 */
export async function getPublicHomeBanner(): Promise<PublicBannerSlide[]> {
  "use cache";
  cacheTag(HOME_BANNER_CACHE_TAG, MEDIA_CACHE_TAG);

  const { enabled, slides } = await getHomeBanner();
  if (!enabled) return [];
  const images = new Map((await getMediaItems(slides.map((slide) => slide.mediaId))).map((image) => [image.id, image]));
  return slides.flatMap((slide, index) => {
    const image = images.get(slide.mediaId);
    if (!image) return [];
    return [
      {
        // The same image may appear twice, so the position keeps keys unique
        id: `${index}-${slide.mediaId}`,
        // Empty alt text falls back to the slide's title
        image: { url: image.url, alt: image.alt || slide.title || "", width: image.width, height: image.height },
        title: slide.title,
        description: slide.description,
        linkUrl: slide.linkUrl,
        linkLabel: slide.linkLabel,
      },
    ];
  });
}
