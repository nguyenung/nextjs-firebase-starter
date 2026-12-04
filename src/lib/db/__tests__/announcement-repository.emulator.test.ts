import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { getAnnouncement, saveAnnouncement } from "@/lib/db/announcement-repository";
import { ANNOUNCEMENT_COLOR } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const announcementRef = () => getAdminDb().collection("settings").doc("announcement");

const FIELDS = {
  message: "Giảm 20% cuối tuần",
  linkUrl: "/khuyen-mai",
  linkLabel: null,
  enabled: true,
  color: ANNOUNCEMENT_COLOR.AMBER,
  startsAt: new Date("2026-11-30T17:00:00.000Z"),
  endsAt: null,
};

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await announcementRef().delete();
});

describe("announcement repository on the emulator", () => {
  it("reads null before the first save", async () => {
    await expect(getAnnouncement()).resolves.toBeNull();
  });

  it("saves the announcement with timestamps and a new version on every save", async () => {
    await saveAnnouncement(FIELDS);
    const first = await getAnnouncement();
    expect(first).toMatchObject({ ...FIELDS, startsAt: Timestamp.fromDate(FIELDS.startsAt) });
    expect(first?.updatedAt).toBeInstanceOf(Timestamp);

    await new Promise((resolve) => setTimeout(resolve, 5));
    await saveAnnouncement({ ...FIELDS, enabled: false, startsAt: null });
    const second = await getAnnouncement();
    expect(second).toMatchObject({ enabled: false, startsAt: null });
    expect(second!.updatedAt.toMillis()).toBeGreaterThan(first!.updatedAt.toMillis());
  });

  it("reads a malformed document defensively", async () => {
    await announcementRef().set({ message: "", updatedAt: Timestamp.now() });
    await expect(getAnnouncement()).resolves.toBeNull();

    await announcementRef().set({ message: "Hi", linkUrl: 5, enabled: "yes", startsAt: "x", updatedAt: Timestamp.now() });
    await expect(getAnnouncement()).resolves.toMatchObject({
      message: "Hi",
      linkUrl: null,
      linkLabel: null,
      enabled: false,
      // Saved before colors existed
      color: ANNOUNCEMENT_COLOR.DARK,
      startsAt: null,
      endsAt: null,
    });

    await announcementRef().set({ message: "Hi", color: "pink", updatedAt: Timestamp.now() });
    await expect(getAnnouncement()).resolves.toMatchObject({ color: ANNOUNCEMENT_COLOR.DARK });
  });
});
