/**
 * Slugs a page cannot take: pages live at `/{slug}`, so these would collide with existing
 * routes (a test compares this list with the folders under src/app), and `new` would collide
 * with the admin's create page.
 */
export const RESERVED_PAGE_SLUGS: ReadonlySet<string> = new Set([
  "account",
  "admin",
  "api",
  "checkout",
  "payment",
  "new",
]);

/** A slug suggested from a title: Vietnamese accents removed ("Giới thiệu" → "gioi-thieu"). */
export function slugify(title: string, maxLength = 80): string {
  return title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, maxLength)
    .replace(/^-+|-+$/g, "");
}
