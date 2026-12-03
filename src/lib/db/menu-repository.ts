import "server-only";

import { FieldValue } from "firebase-admin/firestore";

import { MENU_ITEM_TYPE, type MenuItem, type SiteMenus } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const SETTINGS_COLLECTION = "settings";
const MENUS_ID = "menus";

function menusRef() {
  return getAdminDb().collection(SETTINGS_COLLECTION).doc(MENUS_ID);
}

/** Keeps the items that have the stored shape; the action validated them before saving. */
function readItems(value: unknown): MenuItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is MenuItem =>
      !!item &&
      typeof item.label === "string" &&
      (item.type === MENU_ITEM_TYPE.PAGE || item.type === MENU_ITEM_TYPE.URL) &&
      typeof item.newTab === "boolean",
  );
}

/** The menus as saved; both empty until an admin saves them. */
export async function getSiteMenus(): Promise<SiteMenus> {
  const data = (await menusRef().get()).data();
  return { header: readItems(data?.header), footer: readItems(data?.footer) };
}

/** Replaces both menus, creating the document on first save. */
export async function saveSiteMenus(menus: SiteMenus): Promise<void> {
  await menusRef().set({ header: menus.header, footer: menus.footer, updatedAt: FieldValue.serverTimestamp() });
}
