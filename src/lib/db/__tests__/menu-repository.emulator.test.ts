import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { getSiteMenus, saveSiteMenus } from "@/lib/db/menu-repository";
import { MENU_ITEM_TYPE, type SiteMenus } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const menusRef = () => getAdminDb().collection("settings").doc("menus");

const MENUS: SiteMenus = {
  header: [{ label: "Giới thiệu", type: MENU_ITEM_TYPE.PAGE, pageSlug: "gioi-thieu", url: null, newTab: false }],
  footer: [{ label: "Blog", type: MENU_ITEM_TYPE.URL, pageSlug: null, url: "https://blog.example.com", newTab: true }],
};

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await menusRef().delete();
});

describe("menu repository on the emulator", () => {
  it("reads empty menus before the first save", async () => {
    await expect(getSiteMenus()).resolves.toEqual({ header: [], footer: [] });
  });

  it("saves both menus, replacing what was there", async () => {
    await saveSiteMenus(MENUS);
    await expect(getSiteMenus()).resolves.toEqual(MENUS);
    expect((await menusRef().get()).get("updatedAt")).toBeInstanceOf(Timestamp);

    await saveSiteMenus({ header: [], footer: MENUS.header });
    await expect(getSiteMenus()).resolves.toEqual({ header: [], footer: MENUS.header });
  });

  it("skips items without the stored shape", async () => {
    await menusRef().set({ header: [MENUS.header[0], { label: "x", type: "folder", newTab: false }, null], footer: "x" });
    await expect(getSiteMenus()).resolves.toEqual({ header: MENUS.header, footer: [] });
  });
});
