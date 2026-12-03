import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createPage,
  deletePage,
  getPage,
  getPagesBySlugs,
  isValidPageSlug,
  listPages,
  updatePage,
} from "@/lib/db/page-repository";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const FIELDS = { title: "Giới thiệu", description: "", content: '{"type":"doc"}', published: false, mediaIds: [] };

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(getAdminDb().collection("pages"));
});

describe("page repository on the emulator", () => {
  it("validates slugs", () => {
    expect(isValidPageSlug("gioi-thieu")).toBe(true);
    expect(isValidPageSlug("a".repeat(81))).toBe(false);
    for (const slug of ["Gioi", "a/b", "-a", "a--b", ""]) expect(isValidPageSlug(slug)).toBe(false);
  });

  it("creates a page with timestamps and never overwrites one", async () => {
    await expect(createPage("gioi-thieu", FIELDS)).resolves.toBe("created");
    await expect(createPage("gioi-thieu", { ...FIELDS, title: "Khác" })).resolves.toBe("already_exists");

    const page = await getPage("gioi-thieu");
    expect(page).toMatchObject({ slug: "gioi-thieu", ...FIELDS });
    expect(page?.createdAt).toBeInstanceOf(Timestamp);
    await expect(getPage("a/b")).resolves.toBeNull();
  });

  it("updates only the given fields and never creates a page", async () => {
    await createPage("gioi-thieu", FIELDS);

    await expect(updatePage("gioi-thieu", { published: true })).resolves.toBe("updated");
    await expect(getPage("gioi-thieu")).resolves.toMatchObject({ title: "Giới thiệu", published: true });
    await expect(updatePage("missing", { published: true })).resolves.toBe("not_found");
    await expect(getPage("missing")).resolves.toBeNull();
  });

  it("lists pages, most recently edited first", async () => {
    await createPage("a", FIELDS);
    await createPage("b", FIELDS);
    await updatePage("a", { title: "A mới" });

    await expect(listPages().then((pages) => pages.map((page) => page.slug))).resolves.toEqual(["a", "b"]);
  });

  it("deletes a page, and reports a missing one", async () => {
    await createPage("gioi-thieu", FIELDS);

    await expect(deletePage("gioi-thieu")).resolves.toBe("deleted");
    await expect(getPage("gioi-thieu")).resolves.toBeNull();
    await expect(deletePage("gioi-thieu")).resolves.toBe("not_found");
    await expect(deletePage("a/b")).resolves.toBe("not_found");
  });

  it("gets pages by slug, skipping invalid and missing ones", async () => {
    await createPage("a", FIELDS);
    await createPage("b", { ...FIELDS, published: true });

    const pages = await getPagesBySlugs(["b", "missing", "a/b", "a", "b"]);
    expect(pages.map((page) => [page.slug, page.published]).sort()).toEqual([
      ["a", false],
      ["b", true],
    ]);
    await expect(getPagesBySlugs([])).resolves.toEqual([]);
  });
});
