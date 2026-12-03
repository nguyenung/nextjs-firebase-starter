import "server-only";

import { cacheTag } from "next/cache";

import { getSiteMenus } from "@/lib/db/menu-repository";
import { getPagesBySlugs } from "@/lib/db/page-repository";
import { MENU_ITEM_TYPE } from "@/lib/db/types";
import { toMenuLinks, type MenuLink } from "@/lib/menu-links";

/**
 * Cache tag of the public menus. Expire it after saving the menus, and after any change to a page
 * that can show or hide a page item (create, publish, unpublish, delete).
 */
export const MENUS_CACHE_TAG = "menus";

export type PublicMenus = { header: MenuLink[]; footer: MenuLink[] };

/** The header and footer menus as the site shows them, cached so the layout stays prerendered. */
export async function getPublicMenus(): Promise<PublicMenus> {
  "use cache";
  cacheTag(MENUS_CACHE_TAG);

  const menus = await getSiteMenus();
  const slugs = [...menus.header, ...menus.footer].flatMap((item) =>
    item.type === MENU_ITEM_TYPE.PAGE && item.pageSlug ? [item.pageSlug] : [],
  );
  const published = new Set((await getPagesBySlugs(slugs)).filter((page) => page.published).map((page) => page.slug));
  return { header: toMenuLinks(menus.header, published), footer: toMenuLinks(menus.footer, published) };
}
