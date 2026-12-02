import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { getProduct, isValidProductCode, listActiveProducts } from "@/lib/db/product-repository";
import type { ProductDocument } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

function products() {
  return getAdminDb().collection("products");
}

async function addProduct(code: string, fields: Partial<ProductDocument> = {}) {
  const now = Timestamp.now();
  const data: ProductDocument = {
    name: `Product ${code}`,
    description: "",
    price: 100_000,
    active: true,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
    ...fields,
  };
  await products().doc(code).set(data);
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(products());
});

describe("product repository on the emulator", () => {
  it("reads a product with its code from the document id", async () => {
    await addProduct("basic", { name: "Gói cơ bản", price: 199_000 });

    await expect(getProduct("basic")).resolves.toMatchObject({
      code: "basic",
      name: "Gói cơ bản",
      price: 199_000,
      active: true,
    });
  });

  it("returns hidden products too, so callers decide what to do with them", async () => {
    await addProduct("old", { active: false });

    await expect(getProduct("old")).resolves.toMatchObject({ code: "old", active: false });
  });

  it("returns null for a missing product", async () => {
    await expect(getProduct("missing")).resolves.toBeNull();
  });

  it.each(["", "Basic", "a/b", "../orders", "with space", "-basic", "basic-", "a".repeat(51)])(
    "returns null without reading for the invalid code %j",
    async (code) => {
      expect(isValidProductCode(code)).toBe(false);
      await expect(getProduct(code)).resolves.toBeNull();
    },
  );

  it("lists only active products, by sortOrder", async () => {
    await addProduct("pro", { sortOrder: 20 });
    await addProduct("hidden", { sortOrder: 5, active: false });
    await addProduct("basic", { sortOrder: 10 });
    await addProduct("starter", { sortOrder: 1 });

    const listed = await listActiveProducts();

    expect(listed.map((product) => product.code)).toEqual(["starter", "basic", "pro"]);
  });

  it("lists nothing when no product is on sale", async () => {
    await addProduct("hidden", { active: false });

    await expect(listActiveProducts()).resolves.toEqual([]);
  });
});
