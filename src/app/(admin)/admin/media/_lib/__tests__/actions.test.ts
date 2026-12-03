import { beforeEach, describe, expect, it, vi } from "vitest";

import { refresh, updateTag } from "next/cache";

import {
  confirmImageUploadAction,
  deleteMediaAction,
  listMediaAction,
  requestImageUploadAction,
  updateMediaAltAction,
} from "@/app/(admin)/admin/media/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { listMedia, updateMediaAlt, type Media } from "@/lib/db/media-repository";
import { USER_ROLE } from "@/lib/db/types";
import { deleteUnusedMedia } from "@/lib/media/delete";
import { confirmImageUpload, requestImageUpload } from "@/lib/media/upload";
import { getStorageProvider } from "@/lib/storage";
import type { StorageProvider } from "@/lib/storage/provider";

class RedirectError extends Error {}

vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
// The real module is a "use cache" function; the actions only need its tag
vi.mock("@/lib/products", () => ({ PRODUCTS_CACHE_TAG: "products" }));
vi.mock("@/lib/media/delete", () => ({ deleteUnusedMedia: vi.fn() }));
vi.mock("@/lib/db/media-repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/media-repository")>();
  return { isValidMediaId: actual.isValidMediaId, listMedia: vi.fn(), updateMediaAlt: vi.fn() };
});
vi.mock("@/lib/storage", () => ({ getStorageProvider: vi.fn() }));
vi.mock("@/lib/media/upload", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/media/upload")>();
  return { ...actual, requestImageUpload: vi.fn(), confirmImageUpload: vi.fn() };
});

const storage = { publicUrl: (key: string) => `https://media.test/${key}` } as StorageProvider;
const CONFIRM = { id: "AbCdEfGhIjKlMnOpQrSt", contentType: "image/png", size: 10, width: 1, height: 1, alt: "" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ id: "admin-1", email: null, name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
  vi.mocked(getStorageProvider).mockReturnValue(storage);
});

describe("requestImageUploadAction", () => {
  it("returns the signed target", async () => {
    const target = { url: "https://bucket.test/x", method: "PUT" as const, headers: {}, expiresAt: new Date() };
    vi.mocked(requestImageUpload).mockResolvedValue({ ok: true, id: "id1", key: "media/id1.png", target });

    await expect(requestImageUploadAction({ contentType: "image/png", size: 10 })).resolves.toEqual({
      ok: true,
      id: "id1",
      target,
    });
  });

  it("explains a refused file", async () => {
    vi.mocked(requestImageUpload).mockResolvedValue({ ok: false, error: "size" });

    await expect(requestImageUploadAction({ contentType: "image/png", size: 10 })).resolves.toEqual({
      ok: false,
      message: expect.stringMatching(/^Ảnh tối đa 5 MB\.$/),
    });
  });

  it("says when storage is not configured", async () => {
    vi.mocked(getStorageProvider).mockReturnValue(null);

    await expect(requestImageUploadAction({ contentType: "image/png", size: 10 })).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining("STORAGE_"),
    });
    expect(requestImageUpload).not.toHaveBeenCalled();
  });

  it("reports a storage failure without throwing", async () => {
    vi.mocked(requestImageUpload).mockRejectedValue(new Error("boom"));

    await expect(requestImageUploadAction({ contentType: "image/png", size: 10 })).resolves.toMatchObject({ ok: false });
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(requestImageUploadAction({ contentType: "image/png", size: 10 })).rejects.toThrow(RedirectError);
    expect(requestImageUpload).not.toHaveBeenCalled();
  });
});

describe("confirmImageUploadAction", () => {
  it("records the upload as the session admin and returns it with its public URL", async () => {
    vi.mocked(confirmImageUpload).mockResolvedValue({
      ok: true,
      media: { id: CONFIRM.id, key: `media/${CONFIRM.id}.png`, width: 1, height: 1, alt: "" } as never,
    });

    await expect(confirmImageUploadAction(CONFIRM)).resolves.toEqual({
      ok: true,
      media: { id: CONFIRM.id, url: `https://media.test/media/${CONFIRM.id}.png`, width: 1, height: 1, alt: "" },
    });
    expect(confirmImageUpload).toHaveBeenCalledWith(storage, { ...CONFIRM, createdBy: "admin-1" });
  });

  it("explains a refused upload", async () => {
    vi.mocked(confirmImageUpload).mockResolvedValue({ ok: false, error: "not_uploaded" });

    await expect(confirmImageUploadAction(CONFIRM)).resolves.toMatchObject({
      ok: false,
      message: expect.stringMatching(/Chưa thấy ảnh/),
    });
  });

  it("refuses malformed input without calling the service", async () => {
    await expect(confirmImageUploadAction({ ...CONFIRM, size: "10" } as never)).resolves.toMatchObject({ ok: false });
    expect(confirmImageUpload).not.toHaveBeenCalled();
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(confirmImageUploadAction(CONFIRM)).rejects.toThrow(RedirectError);
    expect(confirmImageUpload).not.toHaveBeenCalled();
  });
});

const IDLE = { status: "idle" } as const;
const ID = "AbCdEfGhIjKlMnOpQrSt";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("listMediaAction", () => {
  it("returns a page with public URLs", async () => {
    vi.mocked(listMedia).mockResolvedValue({
      items: [{ id: ID, key: `media/${ID}.png`, width: 2, height: 1, alt: "A" } as Media],
      offset: 0,
      total: 30,
      nextCursor: ID,
    });

    await expect(listMediaAction({ after: null })).resolves.toEqual({
      items: [{ id: ID, url: `https://media.test/media/${ID}.png`, width: 2, height: 1, alt: "A" }],
      nextCursor: ID,
    });
    expect(listMedia).toHaveBeenCalledWith({ limit: 24, after: null });
  });

  it("ignores a malformed cursor", async () => {
    vi.mocked(listMedia).mockResolvedValue({ items: [], offset: 0, total: 0, nextCursor: null });

    await listMediaAction({ after: "../x" });
    expect(listMedia).toHaveBeenCalledWith({ limit: 24, after: null });
  });

  it("is empty without storage, and admins only", async () => {
    vi.mocked(getStorageProvider).mockReturnValue(null);
    await expect(listMediaAction({ after: null })).resolves.toEqual({ items: [], nextCursor: null });

    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));
    await expect(listMediaAction({ after: null })).rejects.toThrow(RedirectError);
    expect(listMedia).not.toHaveBeenCalled();
  });
});

describe("updateMediaAltAction", () => {
  it("saves the trimmed text and expires the home page cache", async () => {
    vi.mocked(updateMediaAlt).mockResolvedValue("updated");

    await expect(updateMediaAltAction(IDLE, form({ id: ID, alt: "  Ảnh gói Pro  " }))).resolves.toEqual({ status: "saved" });
    expect(updateMediaAlt).toHaveBeenCalledWith(ID, "Ảnh gói Pro");
    expect(updateTag).toHaveBeenCalledWith("products");
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ["a text too long", { id: ID, alt: "x".repeat(301) }, /tối đa 300/],
    ["an invalid id", { id: "../x", alt: "A" }, /không hợp lệ/],
  ])("rejects %s", async (_, fields, message) => {
    await expect(updateMediaAltAction(IDLE, form(fields))).resolves.toMatchObject({
      status: "error",
      message: expect.stringMatching(message),
    });
    expect(updateMediaAlt).not.toHaveBeenCalled();
  });

  it("reports missing media", async () => {
    vi.mocked(updateMediaAlt).mockResolvedValue("not_found");

    await expect(updateMediaAltAction(IDLE, form({ id: ID, alt: "A" }))).resolves.toMatchObject({ status: "error" });
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(updateMediaAltAction(IDLE, form({ id: ID, alt: "A" }))).rejects.toThrow(RedirectError);
    expect(updateMediaAlt).not.toHaveBeenCalled();
  });
});

describe("deleteMediaAction", () => {
  it("deletes unused media", async () => {
    vi.mocked(deleteUnusedMedia).mockResolvedValue({ ok: true });

    await expect(deleteMediaAction(IDLE, form({ id: ID }))).resolves.toEqual({ status: "saved" });
    expect(deleteUnusedMedia).toHaveBeenCalledWith(storage, ID);
    expect(refresh).toHaveBeenCalled();
  });

  it("names the products still using it", async () => {
    vi.mocked(deleteUnusedMedia).mockResolvedValue({ ok: false, reason: "in_use", productNames: ["Basic", "Pro"] });

    await expect(deleteMediaAction(IDLE, form({ id: ID }))).resolves.toEqual({
      status: "error",
      message: expect.stringContaining("Basic, Pro"),
    });
  });

  it("refuses without storage or with an invalid id", async () => {
    await expect(deleteMediaAction(IDLE, form({ id: "../x" }))).resolves.toMatchObject({ status: "error" });
    vi.mocked(getStorageProvider).mockReturnValue(null);
    await expect(deleteMediaAction(IDLE, form({ id: ID }))).resolves.toMatchObject({ status: "error" });
    expect(deleteUnusedMedia).not.toHaveBeenCalled();
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(deleteMediaAction(IDLE, form({ id: ID }))).rejects.toThrow(RedirectError);
    expect(deleteUnusedMedia).not.toHaveBeenCalled();
  });
});
