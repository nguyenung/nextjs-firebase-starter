import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createPageAction,
  deletePageAction,
  setPagePublishedAction,
  updatePageAction,
} from "@/app/(admin)/admin/content/pages/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { getMediaByIds, type Media } from "@/lib/db/media-repository";
import { createPage, deletePage, updatePage } from "@/lib/db/page-repository";
import { USER_ROLE } from "@/lib/db/types";

class RedirectError extends Error {}

vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new RedirectError(path);
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
// The real module is a "use cache" function; the actions only need the tag helper
vi.mock("@/lib/pages", () => ({ pageCacheTag: (slug: string) => `page:${slug}` }));
vi.mock("@/lib/menus", () => ({ MENUS_CACHE_TAG: "menus" }));
vi.mock("@/lib/db/media-repository", () => ({ getMediaByIds: vi.fn() }));
vi.mock("@/lib/db/page-repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/page-repository")>();
  return { isValidPageSlug: actual.isValidPageSlug, createPage: vi.fn(), updatePage: vi.fn(), deletePage: vi.fn() };
});

const IDLE = { status: "idle" } as const;
const CONTENT = JSON.stringify({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Xin chào" }] }],
});
const VALID = { slug: "gioi-thieu", title: "  Giới thiệu  ", description: " Về chúng tôi ", content: CONTENT, published: "on" };

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ id: "admin-1", email: null, name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
  vi.mocked(createPage).mockResolvedValue("created");
  vi.mocked(updatePage).mockResolvedValue("updated");
  vi.mocked(deletePage).mockResolvedValue("deleted");
  // Every asked-for media exists
  vi.mocked(getMediaByIds).mockImplementation(async (ids) => ids.map((id) => ({ id }) as Media));
});

describe("createPageAction", () => {
  it("creates the page with checked content, expires its cache and opens the list", async () => {
    await expect(createPageAction(IDLE, form(VALID))).rejects.toThrow(RedirectError);

    expect(createPage).toHaveBeenCalledWith("gioi-thieu", {
      title: "Giới thiệu",
      description: "Về chúng tôi",
      content: CONTENT,
      published: true,
      mediaIds: [],
    });
    expect(updateTag).toHaveBeenCalledWith("page:gioi-thieu");
    expect(updateTag).toHaveBeenCalledWith("menus");
    expect(redirect).toHaveBeenCalledWith("/admin/content/pages");
  });

  it("saves an unchecked box as a draft", async () => {
    const draft: Record<string, string> = { ...VALID };
    delete draft.published;

    await expect(createPageAction(IDLE, form(draft))).rejects.toThrow(RedirectError);
    expect(createPage).toHaveBeenCalledWith("gioi-thieu", expect.objectContaining({ published: false }));
  });

  it.each([
    ["an invalid slug", { slug: "Giới thiệu" }, /chữ thường/],
    ["a reserved slug", { slug: "checkout" }, /đường dẫn có sẵn/],
    ["the admin's create page slug", { slug: "new" }, /đường dẫn có sẵn/],
    ["an empty title", { title: "  " }, /Nhập tiêu đề/],
    ["unsupported content", { content: JSON.stringify({ type: "doc", content: [{ type: "iframe" }] }) }, /không được hỗ trợ/],
    [
      "an image not from the library",
      { content: JSON.stringify({ type: "doc", content: [{ type: "image", attrs: { src: "https://evil.example/x.png" } }] }) },
      /thư viện ảnh/,
    ],
    [
      "a javascript link",
      {
        content: JSON.stringify({
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] },
          ],
        }),
      },
      /Link chỉ được/,
    ],
  ])("rejects %s and keeps the input", async (_, override, message) => {
    const fields = { ...VALID, ...override };

    await expect(createPageAction(IDLE, form(fields))).resolves.toMatchObject({
      status: "error",
      message: expect.stringMatching(message),
      values: { slug: fields.slug, title: fields.title, content: fields.content },
    });
    expect(createPage).not.toHaveBeenCalled();
  });

  it("reports a taken slug", async () => {
    vi.mocked(createPage).mockResolvedValue("already_exists");

    await expect(createPageAction(IDLE, form(VALID))).resolves.toMatchObject({
      status: "error",
      message: expect.stringContaining("đã được dùng"),
    });
  });

  it("reports a failed write", async () => {
    vi.mocked(createPage).mockRejectedValue(new Error("boom"));

    await expect(createPageAction(IDLE, form(VALID))).resolves.toMatchObject({ status: "error" });
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(createPageAction(IDLE, form(VALID))).rejects.toThrow(RedirectError);
    expect(createPage).not.toHaveBeenCalled();
  });
});

describe("updatePageAction", () => {
  it("saves the page named by the form, never its slug, and expires its cache", async () => {
    await expect(updatePageAction(IDLE, form(VALID))).resolves.toMatchObject({ status: "saved" });

    expect(updatePage).toHaveBeenCalledWith("gioi-thieu", {
      title: "Giới thiệu",
      description: "Về chúng tôi",
      content: CONTENT,
      published: true,
      mediaIds: [],
    });
    expect(updateTag).toHaveBeenCalledWith("page:gioi-thieu");
    expect(updateTag).toHaveBeenCalledWith("menus");
    expect(refresh).toHaveBeenCalled();
  });

  it("reports a missing page", async () => {
    vi.mocked(updatePage).mockResolvedValue("not_found");

    await expect(updatePageAction(IDLE, form(VALID))).resolves.toMatchObject({ status: "error", message: "Không tìm thấy trang." });
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(updatePageAction(IDLE, form(VALID))).rejects.toThrow(RedirectError);
    expect(updatePage).not.toHaveBeenCalled();
  });
});

describe("setPagePublishedAction", () => {
  it.each([
    ["true", true],
    ["false", false],
  ])("sets published to %s", async (value, published) => {
    await setPagePublishedAction(form({ slug: "gioi-thieu", published: value }));

    expect(updatePage).toHaveBeenCalledWith("gioi-thieu", { published });
    expect(updateTag).toHaveBeenCalledWith("page:gioi-thieu");
    expect(updateTag).toHaveBeenCalledWith("menus");
  });

  it("rejects a malformed form without writing", async () => {
    await expect(setPagePublishedAction(form({ slug: "a/b", published: "true" }))).rejects.toThrow();
    expect(updatePage).not.toHaveBeenCalled();
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(setPagePublishedAction(form({ slug: "gioi-thieu", published: "true" }))).rejects.toThrow(RedirectError);
    expect(updatePage).not.toHaveBeenCalled();
  });
});

describe("deletePageAction", () => {
  it("deletes the page and expires its cache", async () => {
    await deletePageAction(form({ slug: "gioi-thieu" }));

    expect(deletePage).toHaveBeenCalledWith("gioi-thieu");
    expect(updateTag).toHaveBeenCalledWith("page:gioi-thieu");
    expect(updateTag).toHaveBeenCalledWith("menus");
    expect(refresh).toHaveBeenCalled();
  });

  it("fails for a missing page or a malformed slug", async () => {
    vi.mocked(deletePage).mockResolvedValue("not_found");
    await expect(deletePageAction(form({ slug: "gioi-thieu" }))).rejects.toThrow(/not found/);
    await expect(deletePageAction(form({ slug: "../x" }))).rejects.toThrow();
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(deletePageAction(form({ slug: "gioi-thieu" }))).rejects.toThrow(RedirectError);
    expect(deletePage).not.toHaveBeenCalled();
  });
});

describe("page images", () => {
  const IMAGE_A = "AAAAAAAAAAAAAAAAAAAA";
  const IMAGE_B = "BBBBBBBBBBBBBBBBBBBB";
  const image = (mediaId: string) => ({ type: "image", attrs: { mediaId, src: `https://media.test/${mediaId}.png`, alt: "x" } });
  const withImages = JSON.stringify({ type: "doc", content: [image(IMAGE_A), image(IMAGE_B), image(IMAGE_A)] });

  it("stores the images by media id only, and lists each once", async () => {
    await expect(updatePageAction(IDLE, form({ ...VALID, content: withImages }))).resolves.toMatchObject({ status: "saved" });

    expect(getMediaByIds).toHaveBeenCalledWith([IMAGE_A, IMAGE_B]);
    const saved = vi.mocked(updatePage).mock.calls[0][1];
    expect(saved.mediaIds).toEqual([IMAGE_A, IMAGE_B]);
    expect(saved.content).not.toContain("media.test");
    expect(saved.content).toContain(`"mediaId":"${IMAGE_A}"`);
  });

  it("rejects an image deleted from the library meanwhile", async () => {
    vi.mocked(getMediaByIds).mockResolvedValue([{ id: IMAGE_A } as Media]);

    await expect(createPageAction(IDLE, form({ ...VALID, content: withImages }))).resolves.toMatchObject({
      status: "error",
      message: expect.stringMatching(/đã bị xoá/),
    });
    expect(createPage).not.toHaveBeenCalled();
  });
});
