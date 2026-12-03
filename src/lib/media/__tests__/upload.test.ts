import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createMedia, getMedia, newMediaId } from "@/lib/db/media-repository";
import {
  confirmImageUpload,
  MAX_IMAGE_BYTES,
  requestImageUpload,
  UPLOAD_ERROR,
  UPLOAD_URL_TTL_SECONDS,
} from "@/lib/media/upload";
import type { StorageProvider } from "@/lib/storage/provider";

vi.mock("@/lib/db/media-repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/media-repository")>();
  return { isValidMediaId: actual.isValidMediaId, newMediaId: vi.fn(), createMedia: vi.fn(), getMedia: vi.fn() };
});

const ID = "AbCdEfGhIjKlMnOpQrSt";

/** A StorageProvider kept in memory: `objects` is what the bucket holds. */
function memoryStorage(objects: Record<string, { contentType: string | null; size: number }> = {}) {
  const storage: StorageProvider = {
    createUploadUrl: vi.fn(async ({ key, contentType }) => ({
      url: `https://bucket.test/${key}?signed`,
      method: "PUT" as const,
      headers: { "Content-Type": contentType },
      expiresAt: new Date("2026-12-03T00:05:00Z"),
    })),
    headObject: vi.fn(async (key: string) => objects[key] ?? null),
    deleteObject: vi.fn(async (key: string) => {
      delete objects[key];
    }),
    publicUrl: (key: string) => `https://media.test/${key}`,
  };
  return storage;
}

const UPLOAD = { id: ID, contentType: "image/webp", size: 1000, width: 800, height: 600, alt: " Ảnh gói ", createdBy: "admin-1" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(newMediaId).mockReturnValue(ID);
  vi.mocked(createMedia).mockResolvedValue("created");
  vi.mocked(getMedia).mockImplementation(async (id) => ({
    id,
    key: `media/${id}.webp`,
    contentType: "image/webp",
    size: 1000,
    width: 800,
    height: 600,
    alt: "Ảnh gói",
    createdBy: "admin-1",
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  }));
});

describe("requestImageUpload", () => {
  it("returns a signed URL for a key derived from a new id and the type", async () => {
    const storage = memoryStorage();

    const result = await requestImageUpload(storage, { contentType: "image/webp", size: 1000 });

    expect(result).toMatchObject({ ok: true, id: ID, key: `media/${ID}.webp` });
    expect(storage.createUploadUrl).toHaveBeenCalledWith({
      key: `media/${ID}.webp`,
      contentType: "image/webp",
      contentLength: 1000,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    });
  });

  it.each([
    ["a GIF", { contentType: "image/gif", size: 1000 }, UPLOAD_ERROR.TYPE],
    ["an SVG", { contentType: "image/svg+xml", size: 1000 }, UPLOAD_ERROR.TYPE],
    ["an empty file", { contentType: "image/png", size: 0 }, UPLOAD_ERROR.SIZE],
    ["a file over the limit", { contentType: "image/png", size: MAX_IMAGE_BYTES + 1 }, UPLOAD_ERROR.SIZE],
    ["a fractional size", { contentType: "image/png", size: 10.5 }, UPLOAD_ERROR.SIZE],
  ])("refuses %s without signing anything", async (_, file, error) => {
    const storage = memoryStorage();

    await expect(requestImageUpload(storage, file)).resolves.toEqual({ ok: false, error });
    expect(storage.createUploadUrl).not.toHaveBeenCalled();
  });

  it("accepts a file of exactly the limit", async () => {
    await expect(
      requestImageUpload(memoryStorage(), { contentType: "image/jpeg", size: MAX_IMAGE_BYTES }),
    ).resolves.toMatchObject({ ok: true, key: `media/${ID}.jpg` });
  });
});

describe("confirmImageUpload", () => {
  it("records an uploaded file that matches what was announced", async () => {
    const storage = memoryStorage({ [`media/${ID}.webp`]: { contentType: "image/webp", size: 1000 } });

    const result = await confirmImageUpload(storage, UPLOAD);

    expect(result).toMatchObject({ ok: true, media: { id: ID } });
    expect(createMedia).toHaveBeenCalledWith(ID, {
      key: `media/${ID}.webp`,
      contentType: "image/webp",
      size: 1000,
      width: 800,
      height: 600,
      alt: "Ảnh gói",
      createdBy: "admin-1",
    });
  });

  it("drops dimensions that are not plausible", async () => {
    const storage = memoryStorage({ [`media/${ID}.webp`]: { contentType: "image/webp", size: 1000 } });

    await confirmImageUpload(storage, { ...UPLOAD, width: -1, height: 1.5 });

    expect(createMedia).toHaveBeenCalledWith(ID, expect.objectContaining({ width: null, height: null }));
  });

  it("reports a file that never reached the bucket", async () => {
    await expect(confirmImageUpload(memoryStorage(), UPLOAD)).resolves.toEqual({
      ok: false,
      error: UPLOAD_ERROR.NOT_UPLOADED,
    });
    expect(createMedia).not.toHaveBeenCalled();
  });

  it.each([
    ["another size", { contentType: "image/webp", size: 999 }],
    ["another type", { contentType: "image/png", size: 1000 }],
  ])("deletes and refuses an object of %s", async (_, stored) => {
    const storage = memoryStorage({ [`media/${ID}.webp`]: stored });

    await expect(confirmImageUpload(storage, UPLOAD)).resolves.toEqual({ ok: false, error: UPLOAD_ERROR.MISMATCH });
    expect(storage.deleteObject).toHaveBeenCalledWith(`media/${ID}.webp`);
    expect(createMedia).not.toHaveBeenCalled();
  });

  it("reports a second confirmation of the same upload", async () => {
    vi.mocked(createMedia).mockResolvedValue("already_exists");
    const storage = memoryStorage({ [`media/${ID}.webp`]: { contentType: "image/webp", size: 1000 } });

    await expect(confirmImageUpload(storage, UPLOAD)).resolves.toEqual({
      ok: false,
      error: UPLOAD_ERROR.ALREADY_CONFIRMED,
    });
  });

  it.each([
    ["an id that is not a media id", { id: "../../secret" }, UPLOAD_ERROR.INVALID_ID],
    ["a type that is not allowed", { contentType: "text/html" }, UPLOAD_ERROR.TYPE],
  ])("refuses %s without looking in the bucket", async (_, override, error) => {
    const storage = memoryStorage();

    await expect(confirmImageUpload(storage, { ...UPLOAD, ...override })).resolves.toEqual({ ok: false, error });
    expect(storage.headObject).not.toHaveBeenCalled();
  });
});
