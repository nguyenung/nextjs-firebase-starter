import { describe, expect, it } from "vitest";

import { MENU_ITEM_TYPE, type MenuItem } from "@/lib/db/types";
import { isAllowedMenuUrl, menuLinkProps, toMenuLinks } from "@/lib/menu-links";

const page = (label: string, pageSlug: string, newTab = false): MenuItem => ({
  label,
  type: MENU_ITEM_TYPE.PAGE,
  pageSlug,
  url: null,
  newTab,
});
const url = (label: string, href: string, newTab = false): MenuItem => ({
  label,
  type: MENU_ITEM_TYPE.URL,
  pageSlug: null,
  url: href,
  newTab,
});

describe("isAllowedMenuUrl", () => {
  it("allows http(s) links and paths on this site", () => {
    for (const value of ["https://example.com", "http://example.com/a?b=1", "HTTPS://EXAMPLE.COM", "/", "/gioi-thieu", "/a#b"]) {
      expect(isAllowedMenuUrl(value)).toBe(true);
    }
  });

  it("rejects other schemes, links that leave the site from a path, and whitespace", () => {
    for (const value of [
      "",
      "mailto:a@example.com",
      "tel:0123",
      "javascript:alert(1)",
      "example.com",
      "//evil.com",
      "/\\evil.com",
      "https://",
      "https:///path",
      "/a b",
      "https://example.com /x",
    ]) {
      expect(isAllowedMenuUrl(value)).toBe(false);
    }
  });
});

describe("toMenuLinks", () => {
  it("keeps the order and hides page items whose page is not published", () => {
    const items = [page("Giới thiệu", "gioi-thieu"), url("Blog", "https://blog.example.com", true), page("Nháp", "nhap")];
    expect(toMenuLinks(items, new Set(["gioi-thieu"]))).toEqual([
      { label: "Giới thiệu", href: "/gioi-thieu", newTab: false },
      { label: "Blog", href: "https://blog.example.com", newTab: true },
    ]);
  });
});

describe("menuLinkProps", () => {
  it("opens new tabs without access to the opener", () => {
    expect(menuLinkProps({ label: "a", href: "/a", newTab: true })).toEqual({ target: "_blank", rel: "noopener noreferrer" });
    expect(menuLinkProps({ label: "a", href: "/a", newTab: false })).toEqual({});
  });
});
