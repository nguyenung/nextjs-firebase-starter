import { MENU_ITEM_TYPE, type MenuItem } from "@/lib/db/types";

/**
 * Whether a menu URL is allowed: an http(s) link or a path on this site ("/..."). A
 * protocol-relative "//host" or "/\host" would leave the site, so neither counts as a path.
 */
export function isAllowedMenuUrl(url: string): boolean {
  if (url === "" || /\s/.test(url)) return false;
  if (url.startsWith("/")) return !url.startsWith("//") && !url.startsWith("/\\");
  return /^https?:\/\/[^/]/i.test(url);
}

/** A menu entry as the site renders it. */
export type MenuLink = { label: string; href: string; newTab: boolean };

/**
 * Menu items as links, in order. A page item shows only while its page is published, so a draft
 * or deleted page never leaves a dead link in the menu.
 */
export function toMenuLinks(items: readonly MenuItem[], publishedSlugs: ReadonlySet<string>): MenuLink[] {
  return items.flatMap((item) => {
    if (item.type === MENU_ITEM_TYPE.PAGE) {
      return item.pageSlug && publishedSlugs.has(item.pageSlug)
        ? [{ label: item.label, href: `/${item.pageSlug}`, newTab: item.newTab }]
        : [];
    }
    return item.url ? [{ label: item.label, href: item.url, newTab: item.newTab }] : [];
  });
}

/** Link attributes of a menu entry; a page opened in a new tab never gets access to this one. */
export function menuLinkProps(link: MenuLink): { target?: "_blank"; rel?: string } {
  return link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
}
