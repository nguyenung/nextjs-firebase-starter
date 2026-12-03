import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createMedia, getMedia, newMediaId } from "@/lib/db/media-repository";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { deleteUnusedMedia } from "@/lib/media/delete";
import type { StorageProvider } from "@/lib/storage/provider";

function memoryStorage() {
  return {
    createUploadUrl: vi.fn(),
    headObject: vi.fn(),
    deleteObject: vi.fn(async () => {}),
    publicUrl: (key: string) => `https://media.test/${key}`,
  } satisfies StorageProvider;
}

async function addMedia(): Promise<string> {
  const id = newMediaId();
  await createMedia(id, {
    key: `media/${id}.webp`,
    contentType: "image/webp",
    size: 1000,
    width: 800,
    height: 600,
    alt: "",
    createdBy: "admin-1",
  });
  return id;
}

async function addProduct(code: string, name: string, imageIds: string[]) {
  const now = Timestamp.now();
  await getAdminDb()
    .collection("products")
    .doc(code)
    .set({ name, description: "", price: 100_000, active: false, sortOrder: 0, imageIds, createdAt: now, updatedAt: now });
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(getAdminDb().collection("media"));
  await getAdminDb().recursiveDelete(getAdminDb().collection("products"));
});

describe("deleteUnusedMedia on the emulator", () => {
  it("deletes unused media and then its file", async () => {
    const storage = memoryStorage();
    const id = await addMedia();
    await addProduct("basic", "Basic", [await addMedia()]);

    await expect(deleteUnusedMedia(storage, id)).resolves.toEqual({ ok: true });

    await expect(getMedia(id)).resolves.toBeNull();
    expect(storage.deleteObject).toHaveBeenCalledWith(`media/${id}.webp`);
  });

  it("refuses while a product uses it, hidden products included, and names them", async () => {
    const storage = memoryStorage();
    const id = await addMedia();
    await addProduct("basic", "Basic", [id]);
    await addProduct("pro", "Pro", ["other", id]);

    const result = await deleteUnusedMedia(storage, id);

    expect(result).toMatchObject({ ok: false, reason: "in_use" });
    expect(result.ok === false && result.reason === "in_use" && [...result.productNames].sort()).toEqual(["Basic", "Pro"]);
    await expect(getMedia(id)).resolves.not.toBeNull();
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it("reports missing media", async () => {
    const storage = memoryStorage();

    await expect(deleteUnusedMedia(storage, newMediaId())).resolves.toEqual({ ok: false, reason: "not_found" });
    await expect(deleteUnusedMedia(storage, "../x")).resolves.toEqual({ ok: false, reason: "not_found" });
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it("still succeeds when the file cannot be deleted: the document is gone, the file only orphaned", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.deleteObject.mockRejectedValue(new Error("network"));
    const id = await addMedia();

    await expect(deleteUnusedMedia(storage, id)).resolves.toEqual({ ok: true });
    await expect(getMedia(id)).resolves.toBeNull();
  });
});
