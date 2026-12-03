import { z } from "zod";

import { isValidPageSlug } from "@/lib/db/page-repository";
import { MAX_MENU_ITEMS, MENU_ITEM_TYPE, MENU_LABEL_MAX_LENGTH, type MenuItem, type SiteMenus } from "@/lib/db/types";
import { isAllowedMenuUrl } from "@/lib/menu-links";

const itemSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, "Nhập tên mục.")
      .max(MENU_LABEL_MAX_LENGTH, `Tên mục tối đa ${MENU_LABEL_MAX_LENGTH} ký tự.`),
    type: z.enum([MENU_ITEM_TYPE.PAGE, MENU_ITEM_TYPE.URL]),
    pageSlug: z.string().nullable(),
    url: z.string().trim().nullable(),
    newTab: z.boolean(),
  })
  .transform((item, ctx): MenuItem => {
    if (item.type === MENU_ITEM_TYPE.PAGE) {
      if (!item.pageSlug || !isValidPageSlug(item.pageSlug)) {
        ctx.addIssue({ code: "custom", message: "Chọn một trang." });
        return z.NEVER;
      }
      // Only the field of the chosen type is kept
      return { label: item.label, type: item.type, pageSlug: item.pageSlug, url: null, newTab: item.newTab };
    }
    if (!item.url || !isAllowedMenuUrl(item.url)) {
      ctx.addIssue({ code: "custom", message: "URL phải bắt đầu bằng http://, https:// hoặc /." });
      return z.NEVER;
    }
    return { label: item.label, type: item.type, pageSlug: null, url: item.url, newTab: item.newTab };
  });

const itemsSchema = z.array(itemSchema).max(MAX_MENU_ITEMS, `Mỗi menu tối đa ${MAX_MENU_ITEMS} mục.`);

export const siteMenusSchema = z.object({ header: itemsSchema, footer: itemsSchema });

const MENU_NAMES: Record<keyof SiteMenus, string> = { header: "Menu đầu trang", footer: "Menu chân trang" };

/** The first problem, saying which menu and item it is in, e.g. "Menu đầu trang, mục 2: Chọn một trang." */
export function describeMenusIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Dữ liệu menu không hợp lệ.";
  const [menu, index] = issue.path;
  const menuName = typeof menu === "string" && menu in MENU_NAMES ? MENU_NAMES[menu as keyof SiteMenus] : null;
  if (!menuName) return "Dữ liệu menu không hợp lệ.";
  return typeof index === "number" ? `${menuName}, mục ${index + 1}: ${issue.message}` : `${menuName}: ${issue.message}`;
}
