import { refresh, updateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { saveMenusAction } from "@/app/(admin)/admin/content/menus/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { saveSiteMenus } from "@/lib/db/menu-repository";
import { getPagesBySlugs, type Page } from "@/lib/db/page-repository";
import { MAX_MENU_ITEMS, MENU_ITEM_TYPE, USER_ROLE } from "@/lib/db/types";

vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
// The real module is a "use cache" function; the action only needs the tag
vi.mock("@/lib/menus", () => ({ MENUS_CACHE_TAG: "menus" }));
vi.mock("@/lib/db/menu-repository", () => ({ saveSiteMenus: vi.fn() }));
vi.mock("@/lib/db/page-repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/page-repository")>();
  return { isValidPageSlug: actual.isValidPageSlug, getPagesBySlugs: vi.fn() };
});

const pageItem = { label: " Giới thiệu ", type: MENU_ITEM_TYPE.PAGE, pageSlug: "gioi-thieu", url: "ignored", newTab: false };
const urlItem = { label: "Blog", type: MENU_ITEM_TYPE.URL, pageSlug: "ignored", url: " https://blog.example.com ", newTab: true };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ id: "admin-1", email: null, name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
  // Every asked-for page exists
  vi.mocked(getPagesBySlugs).mockImplementation(async (slugs) => slugs.map((slug) => ({ slug }) as Page));
});

describe("saveMenusAction", () => {
  it("saves normalized items and expires the menus cache", async () => {
    await expect(saveMenusAction({ header: [pageItem, urlItem], footer: [] })).resolves.toEqual({ ok: true });

    expect(saveSiteMenus).toHaveBeenCalledWith({
      header: [
        { label: "Giới thiệu", type: MENU_ITEM_TYPE.PAGE, pageSlug: "gioi-thieu", url: null, newTab: false },
        { label: "Blog", type: MENU_ITEM_TYPE.URL, pageSlug: null, url: "https://blog.example.com", newTab: true },
      ],
      footer: [],
    });
    expect(updateTag).toHaveBeenCalledWith("menus");
    expect(refresh).toHaveBeenCalled();
  });

  it("checks access first", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new Error("forbidden"));
    await expect(saveMenusAction({ header: [], footer: [] })).rejects.toThrow("forbidden");
    expect(saveSiteMenus).not.toHaveBeenCalled();
  });

  it.each([
    ["mailto:", { ...urlItem, url: "mailto:a@example.com" }, "Menu đầu trang, mục 1: URL phải"],
    ["a protocol-relative URL", { ...urlItem, url: "//evil.com" }, "Menu đầu trang, mục 1: URL phải"],
    ["an empty label", { ...pageItem, label: "  " }, "Menu đầu trang, mục 1: Nhập tên mục."],
    ["a long label", { ...pageItem, label: "a".repeat(41) }, "tối đa 40 ký tự"],
    ["no page", { ...pageItem, pageSlug: null }, "Chọn một trang."],
    ["an unknown type", { ...pageItem, type: "folder" }, "Menu đầu trang, mục 1:"],
  ])("rejects %s", async (_name, item, message) => {
    const result = await saveMenusAction({ header: [item], footer: [] });
    expect(result).toEqual({ ok: false, message: expect.stringContaining(message) });
    expect(saveSiteMenus).not.toHaveBeenCalled();
  });

  it("names the footer menu and rejects too many items", async () => {
    await expect(saveMenusAction({ header: [], footer: [pageItem, { ...urlItem, url: "tel:1" }] })).resolves.toEqual({
      ok: false,
      message: expect.stringContaining("Menu chân trang, mục 2"),
    });
    const result = await saveMenusAction({ header: Array(MAX_MENU_ITEMS + 1).fill(urlItem), footer: [] });
    expect(result).toEqual({ ok: false, message: `Menu đầu trang: Mỗi menu tối đa ${MAX_MENU_ITEMS} mục.` });
  });

  it("rejects malformed input", async () => {
    await expect(saveMenusAction(null)).resolves.toMatchObject({ ok: false });
    await expect(saveMenusAction({ header: "x" })).resolves.toMatchObject({ ok: false });
  });

  it("rejects a page that no longer exists", async () => {
    vi.mocked(getPagesBySlugs).mockResolvedValue([]);
    await expect(saveMenusAction({ header: [pageItem], footer: [] })).resolves.toEqual({
      ok: false,
      message: expect.stringContaining('"gioi-thieu" không còn tồn tại'),
    });
    expect(saveSiteMenus).not.toHaveBeenCalled();
  });

  it("reports a failed save without expiring the cache", async () => {
    vi.mocked(saveSiteMenus).mockRejectedValue(new Error("down"));
    await expect(saveMenusAction({ header: [urlItem], footer: [] })).resolves.toEqual({
      ok: false,
      message: "Không lưu được menu. Vui lòng thử lại.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });
});
