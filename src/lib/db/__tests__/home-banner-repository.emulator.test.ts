import { beforeEach, describe, expect, it } from "vitest";

import {
  getHomeBanner,
  isMediaInHomeBannerInTransaction,
  saveHomeBanner,
} from "@/lib/db/home-banner-repository";
import type { BannerSlide } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const bannerRef = () => getAdminDb().collection("settings").doc("homeBanner");

const slide = (mediaId: string, title: string | null = null): BannerSlide => ({
  mediaId,
  title,
  description: null,
  linkUrl: null,
  linkLabel: null,
});

const inBanner = (mediaId: string) =>
  getAdminDb().runTransaction((tx) => isMediaInHomeBannerInTransaction(tx, mediaId));

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await bannerRef().delete();
});

describe("home banner repository on the emulator", () => {
  it("reads an empty banner, switched on, before the first save", async () => {
    await expect(getHomeBanner()).resolves.toEqual({ enabled: true, slides: [] });
    await expect(inBanner("a")).resolves.toBe(false);
  });

  it("saves slides in order with their media ids, replacing what was there", async () => {
    const slides = [slide("b", "Sale"), { ...slide("a"), linkUrl: "/khuyen-mai", linkLabel: "Mua ngay" }, slide("b")];
    await saveHomeBanner({ enabled: true, slides });

    await expect(getHomeBanner()).resolves.toEqual({ enabled: true, slides });
    expect((await bannerRef().get()).get("mediaIds")).toEqual(["b", "a"]);
    await expect(inBanner("a")).resolves.toBe(true);

    await saveHomeBanner({ enabled: false, slides: [slide("c")] });
    await expect(getHomeBanner()).resolves.toEqual({ enabled: false, slides: [slide("c")] });
    await expect(inBanner("a")).resolves.toBe(false);
    // Switched off, its images are still in use
    await expect(inBanner("c")).resolves.toBe(true);
  });

  it("skips slides without an image and shows a banner saved before the switch existed", async () => {
    await bannerRef().set({ slides: [{ title: "x" }, null, { mediaId: "a", title: 5 }], mediaIds: ["a"] });
    await expect(getHomeBanner()).resolves.toEqual({ enabled: true, slides: [slide("a")] });
  });
});
