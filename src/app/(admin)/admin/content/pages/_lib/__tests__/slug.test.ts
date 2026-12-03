import { readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { RESERVED_PAGE_SLUGS, slugify } from "@/app/(admin)/admin/content/pages/_lib/slug";

/** First URL segments of the app's routes: folders under src/app, looking through route groups. */
function topLevelSegments(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      // Route groups `(name)` do not appear in URLs; private `_folders` and params `[slug]` are not segments
      if (entry.name.startsWith("(")) return topLevelSegments(join(dir, entry.name));
      if (entry.name.startsWith("_") || entry.name.startsWith("[")) return [];
      return [entry.name];
    });
}

describe("RESERVED_PAGE_SLUGS", () => {
  it("covers every top-level route, so no page can hide one", () => {
    const segments = topLevelSegments(join(process.cwd(), "src/app"));

    expect(segments.length).toBeGreaterThan(0);
    for (const segment of segments) expect(RESERVED_PAGE_SLUGS, `add "${segment}" to RESERVED_PAGE_SLUGS`).toContain(segment);
  });
});

describe("slugify", () => {
  it.each([
    ["Giới thiệu", "gioi-thieu"],
    ["Chính sách bảo mật & điều khoản", "chinh-sach-bao-mat-dieu-khoan"],
    ["  Đặt hàng — Hướng dẫn  ", "dat-hang-huong-dan"],
    ["FAQ 2027", "faq-2027"],
    ["!!!", ""],
  ])("turns %j into %j", (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });

  it("cuts long titles without a trailing dash", () => {
    expect(slugify("ab cd ef", 6)).toBe("ab-cd");
  });
});
