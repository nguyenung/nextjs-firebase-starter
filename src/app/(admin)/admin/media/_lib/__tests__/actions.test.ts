import { beforeEach, describe, expect, it, vi } from "vitest";

import { confirmImageUploadAction, requestImageUploadAction } from "@/app/(admin)/admin/media/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { USER_ROLE } from "@/lib/db/types";
import { confirmImageUpload, requestImageUpload } from "@/lib/media/upload";
import { getStorageProvider } from "@/lib/storage";
import type { StorageProvider } from "@/lib/storage/provider";

class RedirectError extends Error {}

vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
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
