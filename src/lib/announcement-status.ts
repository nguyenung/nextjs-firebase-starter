/** Where an announcement stands at a moment; shared by the admin form and the public bar. */
export const ANNOUNCEMENT_STATUS = {
  OFF: "off",
  SCHEDULED: "scheduled",
  LIVE: "live",
  EXPIRED: "expired",
} as const;

export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUS)[keyof typeof ANNOUNCEMENT_STATUS];

/** Display window in epoch milliseconds; null for no bound. The end is exclusive. */
export type AnnouncementWindow = { startsAt: number | null; endsAt: number | null };

export function getAnnouncementStatus(
  announcement: AnnouncementWindow & { enabled: boolean },
  now: number,
): AnnouncementStatus {
  if (!announcement.enabled) return ANNOUNCEMENT_STATUS.OFF;
  if (announcement.startsAt !== null && now < announcement.startsAt) return ANNOUNCEMENT_STATUS.SCHEDULED;
  if (announcement.endsAt !== null && now >= announcement.endsAt) return ANNOUNCEMENT_STATUS.EXPIRED;
  return ANNOUNCEMENT_STATUS.LIVE;
}

/** Whether an enabled announcement is inside its window at `now`. */
export function isInAnnouncementWindow(window: AnnouncementWindow, now: number): boolean {
  return getAnnouncementStatus({ ...window, enabled: true }, now) === ANNOUNCEMENT_STATUS.LIVE;
}

/** The next moment after `now` at which the bar appears or disappears, or null when none is left. */
export function nextAnnouncementChange(window: AnnouncementWindow, now: number): number | null {
  const upcoming = [window.startsAt, window.endsAt].filter((time): time is number => time !== null && time > now);
  return upcoming.length > 0 ? Math.min(...upcoming) : null;
}

/** localStorage key holding the version of the announcement the visitor closed. */
export const ANNOUNCEMENT_DISMISSED_KEY = "announcement-dismissed";

/** Link text when the admin leaves it empty. */
export const DEFAULT_ANNOUNCEMENT_LINK_LABEL = "Xem thêm";

/** DOM id of the bar, found by the inline script that hides it before the first paint. */
export const ANNOUNCEMENT_BAR_ID = "announcement-bar";
