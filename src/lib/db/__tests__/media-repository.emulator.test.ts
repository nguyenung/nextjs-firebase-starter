import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createMedia,
  getMedia,
  getMediaByIds,
  isValidMediaId,
  listMedia,
  newMediaId,
  updateMediaAlt,
  type NewMedia,
} from "@/lib/db/media-repository";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const media = (id: string): NewMedia => ({
  key: `media/${id}.webp`,
  contentType: "image/webp",
  size: 1000,
  width: 800,
  height: 600,
  alt: "Ảnh",
  createdBy: "admin-1",
});

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(getAdminDb().collection("media"));
});

describe("media repository on the emulator", () => {
  it("hands out valid ids without writing anything", async () => {
    const id = newMediaId();

    expect(isValidMediaId(id)).toBe(true);
    await expect(getMedia(id)).resolves.toBeNull();
  });

  it("creates media with timestamps and never overwrites it", async () => {
    const id = newMediaId();

    await expect(createMedia(id, media(id))).resolves.toBe("created");
    await expect(createMedia(id, { ...media(id), alt: "Khác" })).resolves.toBe("already_exists");

    const stored = await getMedia(id);
    expect(stored).toMatchObject({ id, ...media(id) });
    expect(stored?.createdAt).toBeInstanceOf(Timestamp);
  });

  it("updates the alt text of existing media only", async () => {
    const id = newMediaId();
    await createMedia(id, media(id));

    await expect(updateMediaAlt(id, "Ảnh mới")).resolves.toBe("updated");
    await expect(getMedia(id)).resolves.toMatchObject({ alt: "Ảnh mới" });
    await expect(updateMediaAlt(newMediaId(), "x")).resolves.toBe("not_found");
    await expect(updateMediaAlt("../x", "x")).resolves.toBe("not_found");
  });

  it("pages media, newest first", async () => {
    const ids = [newMediaId(), newMediaId(), newMediaId()];
    for (const id of ids) await createMedia(id, media(id));

    const first = await listMedia({ limit: 2, after: null });
    expect(first.items.map((item) => item.id)).toEqual([ids[2], ids[1]]);
    expect(first.total).toBe(3);
    const second = await listMedia({ limit: 2, after: first.nextCursor });
    expect(second.items.map((item) => item.id)).toEqual([ids[0]]);
  });

  it("reads several media at once, in the order asked, skipping missing and invalid ids", async () => {
    const [a, b] = [newMediaId(), newMediaId()];
    await createMedia(a, media(a));
    await createMedia(b, media(b));

    const found = await getMediaByIds([b, newMediaId(), "../x", a, b]);
    expect(found.map((item) => item.id)).toEqual([b, a]);
    expect(found[0]).toMatchObject(media(b));
    await expect(getMediaByIds([])).resolves.toEqual([]);
  });
});
