import "server-only";

import { cacheTag } from "next/cache";

import { getAnnouncement } from "@/lib/db/announcement-repository";
import type { AnnouncementColor } from "@/lib/db/types";

/** Cache tag of the public announcement; expire it after saving the announcement. */
export const ANNOUNCEMENT_CACHE_TAG = "announcement";

/** What the public bar needs. Times are epoch milliseconds, checked in the browser. */
export type PublicAnnouncement = {
  /** Changes on every save, so a closed announcement shows again once it is edited. */
  version: string;
  message: string;
  linkUrl: string | null;
  linkLabel: string | null;
  color: AnnouncementColor;
  startsAt: number | null;
  endsAt: number | null;
};

/**
 * The enabled announcement, or null. Cached so pages stay prerendered; the start and end times are
 * compared in the browser, so the bar appears and disappears on time without expiring the cache.
 */
export async function getPublicAnnouncement(): Promise<PublicAnnouncement | null> {
  "use cache";
  cacheTag(ANNOUNCEMENT_CACHE_TAG);

  const announcement = await getAnnouncement();
  if (!announcement?.enabled) return null;
  return {
    version: String(announcement.updatedAt.toMillis()),
    message: announcement.message,
    linkUrl: announcement.linkUrl,
    linkLabel: announcement.linkLabel,
    color: announcement.color,
    startsAt: announcement.startsAt?.toMillis() ?? null,
    endsAt: announcement.endsAt?.toMillis() ?? null,
  };
}
