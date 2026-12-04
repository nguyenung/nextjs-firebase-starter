import { describe, expect, it } from "vitest";

import { ANNOUNCEMENT_COLORS, announcementColorClasses } from "@/lib/announcement-colors";
import { announcementScript } from "@/lib/announcement-script";
import {
  ANNOUNCEMENT_DISMISSED_KEY,
  ANNOUNCEMENT_STATUS,
  getAnnouncementStatus,
  isInAnnouncementWindow,
  nextAnnouncementChange,
} from "@/lib/announcement-status";
import { ANNOUNCEMENT_COLOR } from "@/lib/db/types";

const START = 1_000;
const END = 2_000;

describe("getAnnouncementStatus", () => {
  it("reports off, scheduled, live and expired", () => {
    const bounds = { enabled: true, startsAt: START, endsAt: END };
    expect(getAnnouncementStatus({ ...bounds, enabled: false }, 1_500)).toBe(ANNOUNCEMENT_STATUS.OFF);
    expect(getAnnouncementStatus(bounds, START - 1)).toBe(ANNOUNCEMENT_STATUS.SCHEDULED);
    expect(getAnnouncementStatus(bounds, START)).toBe(ANNOUNCEMENT_STATUS.LIVE);
    expect(getAnnouncementStatus(bounds, END - 1)).toBe(ANNOUNCEMENT_STATUS.LIVE);
    expect(getAnnouncementStatus(bounds, END)).toBe(ANNOUNCEMENT_STATUS.EXPIRED);
  });

  it("treats a missing bound as open", () => {
    expect(isInAnnouncementWindow({ startsAt: null, endsAt: null }, 0)).toBe(true);
    expect(isInAnnouncementWindow({ startsAt: null, endsAt: END }, END + 1)).toBe(false);
    expect(isInAnnouncementWindow({ startsAt: START, endsAt: null }, 10 ** 12)).toBe(true);
  });
});

describe("nextAnnouncementChange", () => {
  it("returns the next bound after now", () => {
    expect(nextAnnouncementChange({ startsAt: START, endsAt: END }, 0)).toBe(START);
    expect(nextAnnouncementChange({ startsAt: START, endsAt: END }, START)).toBe(END);
    expect(nextAnnouncementChange({ startsAt: START, endsAt: END }, END)).toBeNull();
    expect(nextAnnouncementChange({ startsAt: null, endsAt: null }, 0)).toBeNull();
  });
});

describe("announcementScript", () => {
  /** Runs the script against a fake bar and storage; returns whether it hid the bar. */
  function run(
    announcement: { version: string; startsAt: number | null; endsAt: number | null },
    { now, stored, storageThrows = false }: { now: number; stored?: string; storageThrows?: boolean },
  ) {
    const bar = { hidden: false };
    const document = { getElementById: (id: string) => (id === "announcement-bar" ? bar : null) };
    const localStorage = {
      getItem: (key: string) => {
        if (storageThrows) throw new Error("blocked");
        return key === ANNOUNCEMENT_DISMISSED_KEY ? (stored ?? null) : null;
      },
    };
    const DateStub = { now: () => now };
    new Function("document", "localStorage", "Date", announcementScript(announcement))(document, localStorage, DateStub);
    return bar.hidden;
  }

  const announcement = { version: "123", startsAt: START, endsAt: END };

  it("keeps the bar inside its window", () => {
    expect(run(announcement, { now: 1_500 })).toBe(false);
    expect(run(announcement, { now: 1_500, stored: "122" })).toBe(false);
    expect(run(announcement, { now: 1_500, storageThrows: true })).toBe(false);
  });

  it("hides it outside its window or when this version was closed", () => {
    expect(run(announcement, { now: START - 1 })).toBe(true);
    expect(run(announcement, { now: END })).toBe(true);
    expect(run(announcement, { now: 1_500, stored: "123" })).toBe(true);
  });

  it("never lets data close the script tag", () => {
    expect(announcementScript({ version: "</script><script>", startsAt: null, endsAt: null })).not.toContain("</script>");
  });
});

describe("announcementColorClasses", () => {
  it("gives every palette color its classes and falls back to the dark bar", () => {
    for (const color of Object.values(ANNOUNCEMENT_COLOR)) {
      expect(announcementColorClasses(color)).toBe(ANNOUNCEMENT_COLORS[color].className);
    }
    expect(announcementColorClasses("pink")).toBe(ANNOUNCEMENT_COLORS[ANNOUNCEMENT_COLOR.DARK].className);
  });
});
