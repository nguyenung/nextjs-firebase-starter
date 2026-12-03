"use server";

import { refresh, updateTag } from "next/cache";

import { requireAdmin } from "@/lib/auth/guards";
import { saveSiteMenus } from "@/lib/db/menu-repository";
import { getPagesBySlugs } from "@/lib/db/page-repository";
import { MENU_ITEM_TYPE } from "@/lib/db/types";
import { MENUS_CACHE_TAG } from "@/lib/menus";

import { describeMenusIssue, siteMenusSchema } from "./schema";

export type SaveMenusResult = { ok: true } | { ok: false; message: string };

/**
 * Replaces the header and footer menus. Admins only. A page item must point at an existing page
 * (a draft is allowed: it shows once the page is published).
 */
export async function saveMenusAction(input: unknown): Promise<SaveMenusResult> {
  await requireAdmin();

  const parsed = siteMenusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: describeMenusIssue(parsed.error) };
  const menus = parsed.data;

  try {
    const slugs = [...menus.header, ...menus.footer].flatMap((item) =>
      item.type === MENU_ITEM_TYPE.PAGE && item.pageSlug ? [item.pageSlug] : [],
    );
    const existing = new Set((await getPagesBySlugs(slugs)).map((page) => page.slug));
    const missing = slugs.find((slug) => !existing.has(slug));
    if (missing) return { ok: false, message: `Trang "${missing}" không còn tồn tại. Hãy chọn trang khác.` };

    await saveSiteMenus(menus);
  } catch (error) {
    console.error("[admin/menus] Save failed:", error);
    return { ok: false, message: "Không lưu được menu. Vui lòng thử lại." };
  }

  updateTag(MENUS_CACHE_TAG);
  // Re-render the admin page, so the editor starts from what was saved
  refresh();
  return { ok: true };
}
