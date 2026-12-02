import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { placeOrder, quoteOrder } from "@/lib/checkout/place-order";
import { createOrder, getOrderByCode } from "@/lib/db/order-repository";
import type { Product } from "@/lib/db/product-repository";
import { DISCOUNT_TYPE, type PromoCodeDocument } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { generateOrderCode } from "@/lib/payments/order-code";
import { PROMO_REJECTION } from "@/lib/pricing";

vi.mock("@/lib/payments/order-code", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/payments/order-code")>();
  return { ...actual, generateOrderCode: vi.fn(actual.generateOrderCode) };
});

const NOW = new Date("2026-12-10T00:00:00Z");
// Contending transactions on one document are serialized by the emulator and take a few seconds
const CONCURRENCY_TIMEOUT_MS = 30_000;
const created = Timestamp.fromDate(new Date("2026-11-01T00:00:00Z"));

const PRODUCT: Product = {
  code: "pro",
  name: "Gói nâng cao",
  description: "",
  price: 499_000,
  active: true,
  sortOrder: 20,
  discount: { type: DISCOUNT_TYPE.PERCENT, value: 20, startsAt: null, endsAt: null },
  createdAt: created,
  updatedAt: created,
};

function promoCodes() {
  return getAdminDb().collection("promoCodes");
}

async function addPromo(code: string, terms: Partial<PromoCodeDocument> = {}) {
  const data: PromoCodeDocument = {
    type: DISCOUNT_TYPE.FIXED,
    value: 50_000,
    maxDiscount: null,
    minOrderAmount: null,
    productCodes: null,
    startsAt: null,
    endsAt: null,
    maxRedemptions: null,
    perUserLimit: null,
    redemptionCount: 0,
    active: true,
    createdAt: created,
    updatedAt: created,
    ...terms,
  };
  await promoCodes().doc(code).set(data);
}

async function redemptionCount(code: string) {
  return (await promoCodes().doc(code).get()).get("redemptionCount");
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(getAdminDb().collection("orders"));
  await getAdminDb().recursiveDelete(promoCodes());
  vi.mocked(generateOrderCode).mockClear();
});

describe("placeOrder on the emulator", () => {
  it("creates an order priced with the product discount when there is no code", async () => {
    const result = await placeOrder({ userId: "user-1", product: PRODUCT, promoCode: null, now: NOW });

    expect(result).toMatchObject({ outcome: "created" });
    const order = await getOrderByCode(result.outcome === "created" ? result.orderCode : "");
    expect(order).toMatchObject({
      userId: "user-1",
      productCode: "pro",
      productName: "Gói nâng cao",
      listPrice: 499_000,
      productDiscount: 99_800,
      promoCode: null,
      promoDiscount: 0,
      amount: 399_200,
      status: "pending",
    });
  });

  it("applies a code on top of the product discount and records the redemption with the order", async () => {
    await addPromo("WELCOME10", { type: DISCOUNT_TYPE.PERCENT, value: 10, maxDiscount: 30_000 });

    const result = await placeOrder({ userId: "user-1", product: PRODUCT, promoCode: "WELCOME10", now: NOW });
    if (result.outcome !== "created") throw new Error(`Expected an order, got ${result.outcome}`);

    // 10% of 399,200 is 39,920, capped at 30,000
    await expect(getOrderByCode(result.orderCode)).resolves.toMatchObject({
      listPrice: 499_000,
      productDiscount: 99_800,
      promoCode: "WELCOME10",
      promoDiscount: 30_000,
      amount: 369_200,
    });
    expect(await redemptionCount("WELCOME10")).toBe(1);
    const redemption = await promoCodes().doc("WELCOME10").collection("redemptions").doc(result.orderCode).get();
    expect(redemption.data()).toMatchObject({ userId: "user-1", discount: 30_000 });
    expect(redemption.get("createdAt")).toBeInstanceOf(Timestamp);
  });

  it("creates nothing and counts nothing when the code is rejected", async () => {
    await addPromo("PROONLY", { productCodes: ["basic"] });

    await expect(placeOrder({ userId: "user-1", product: PRODUCT, promoCode: "PROONLY", now: NOW })).resolves.toEqual({
      outcome: "promo_rejected",
      refusal: { ok: false, reason: PROMO_REJECTION.PRODUCT },
    });
    expect((await getAdminDb().collection("orders").get()).size).toBe(0);
    expect(await redemptionCount("PROONLY")).toBe(0);
  });

  it("rejects a code that does not exist", async () => {
    await expect(placeOrder({ userId: "user-1", product: PRODUCT, promoCode: "NOPE", now: NOW })).resolves.toEqual({
      outcome: "promo_rejected",
      refusal: { ok: false, reason: PROMO_REJECTION.NOT_FOUND },
    });
  });

  it("never lets concurrent orders exceed the total limit", async () => {
    await addPromo("LIMITED2", { maxRedemptions: 2 });

    const results = await Promise.all(
      ["a", "b", "c", "d", "e"].map((userId) =>
        placeOrder({ userId, product: PRODUCT, promoCode: "LIMITED2", now: NOW }),
      ),
    );

    expect(results.filter((result) => result.outcome === "created")).toHaveLength(2);
    expect(results.filter((result) => result.outcome === "promo_rejected")).toEqual(
      Array(3).fill({ outcome: "promo_rejected", refusal: { ok: false, reason: PROMO_REJECTION.EXHAUSTED } }),
    );
    expect(await redemptionCount("LIMITED2")).toBe(2);
    expect((await getAdminDb().collection("orders").get()).size).toBe(2);
  }, CONCURRENCY_TIMEOUT_MS);

  it("never lets one user's concurrent orders exceed the per-user limit", async () => {
    await addPromo("ONCE", { perUserLimit: 1 });

    const results = await Promise.all(
      [1, 2, 3].map(() => placeOrder({ userId: "user-1", product: PRODUCT, promoCode: "ONCE", now: NOW })),
    );

    expect(results.filter((result) => result.outcome === "created")).toHaveLength(1);
    expect(await redemptionCount("ONCE")).toBe(1);
    // Another user still can
    await expect(
      placeOrder({ userId: "user-2", product: PRODUCT, promoCode: "ONCE", now: NOW }),
    ).resolves.toMatchObject({ outcome: "created" });
  }, CONCURRENCY_TIMEOUT_MS);

  it("draws a new order code when the first one is taken", async () => {
    await createOrder({
      orderCode: "DH00000001",
      userId: "someone",
      productCode: "pro",
      productName: "Gói nâng cao",
      listPrice: 499_000,
      productDiscount: 0,
      promoCode: null,
      promoDiscount: 0,
      amount: 499_000,
    });
    await addPromo("WELCOME10");
    vi.mocked(generateOrderCode).mockReturnValueOnce("DH00000001").mockReturnValueOnce("DH00000002");

    await expect(
      placeOrder({ userId: "user-1", product: PRODUCT, promoCode: "WELCOME10", now: NOW }),
    ).resolves.toMatchObject({ outcome: "created", orderCode: "DH00000002" });
    await expect(getOrderByCode("DH00000001")).resolves.toMatchObject({ userId: "someone" });
    expect(await redemptionCount("WELCOME10")).toBe(1);
  });

  it("gives up after 5 taken codes", async () => {
    await createOrder({
      orderCode: "DH00000001",
      userId: "someone",
      productCode: "pro",
      productName: "Gói nâng cao",
      listPrice: 499_000,
      productDiscount: 0,
      promoCode: null,
      promoDiscount: 0,
      amount: 499_000,
    });
    vi.mocked(generateOrderCode).mockReturnValue("DH00000001");

    await expect(placeOrder({ userId: "user-1", product: PRODUCT, promoCode: null, now: NOW })).rejects.toThrow(
      /free order code/,
    );
    expect(generateOrderCode).toHaveBeenCalledTimes(5);
    vi.mocked(generateOrderCode).mockReset();
  });
});

describe("quoteOrder on the emulator", () => {
  it("prices with a code without redeeming it", async () => {
    await addPromo("SAVE50K", { minOrderAmount: 200_000 });

    await expect(quoteOrder({ userId: "user-1", product: PRODUCT, promoCode: "SAVE50K", now: NOW })).resolves.toEqual({
      ok: true,
      price: { listPrice: 499_000, productDiscount: 99_800, promoCode: "SAVE50K", promoDiscount: 50_000, amount: 349_200 },
    });
    expect(await redemptionCount("SAVE50K")).toBe(0);
  });

  it("counts the user's earlier redemptions", async () => {
    await addPromo("ONCE", { perUserLimit: 1 });
    await placeOrder({ userId: "user-1", product: PRODUCT, promoCode: "ONCE", now: NOW });

    await expect(quoteOrder({ userId: "user-1", product: PRODUCT, promoCode: "ONCE", now: NOW })).resolves.toEqual({
      ok: false,
      reason: PROMO_REJECTION.USER_LIMIT,
    });
    await expect(quoteOrder({ userId: "user-2", product: PRODUCT, promoCode: "ONCE", now: NOW })).resolves.toMatchObject({
      ok: true,
    });
  });
});
