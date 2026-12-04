import "server-only";

import { FieldValue, type Transaction } from "firebase-admin/firestore";

import type { BannerSlide, HomeBanner } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const SETTINGS_COLLECTION = "settings";
const HOME_BANNER_ID = "homeBanner";

function homeBannerRef() {
  return getAdminDb().collection(SETTINGS_COLLECTION).doc(HOME_BANNER_ID);
}

const optionalString = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

/** Keeps the slides that have an image; the action validated them before saving. */
function readSlides(value: unknown): BannerSlide[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((slide) =>
    slide && typeof slide.mediaId === "string" && slide.mediaId !== ""
      ? [
          {
            mediaId: slide.mediaId,
            title: optionalString(slide.title),
            description: optionalString(slide.description),
            linkUrl: optionalString(slide.linkUrl),
            linkLabel: optionalString(slide.linkLabel),
          },
        ]
      : [],
  );
}

/** The banner with its slides in order; on and empty until an admin saves it. */
export async function getHomeBanner(): Promise<HomeBanner> {
  const data = (await homeBannerRef().get()).data();
  // Saved before the switch existed: shown
  return { enabled: data?.enabled !== false, slides: readSlides(data?.slides) };
}

/** Replaces the banner; `mediaIds` is derived here so it always matches the slides. */
export async function saveHomeBanner({ enabled, slides }: HomeBanner): Promise<void> {
  await homeBannerRef().set({
    enabled,
    slides,
    mediaIds: [...new Set(slides.map((slide) => slide.mediaId))],
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * Whether a banner slide uses this media, read in a transaction (see deleteUnusedMedia). A banner
 * switched off still counts: its slides come back when it is switched on.
 */
export async function isMediaInHomeBannerInTransaction(tx: Transaction, mediaId: string): Promise<boolean> {
  const mediaIds: unknown = (await tx.get(homeBannerRef())).get("mediaIds");
  return Array.isArray(mediaIds) && mediaIds.includes(mediaId);
}
