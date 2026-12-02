import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createPromoCode,
  getPromoCode,
  listPromoCodes,
  listRedemptions,
  updatePromoCode,
  type PromoCodeFields,
} from "@/lib/db/promo-code-repository";
import { DISCOUNT_TYPE } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const FIELDS: PromoCodeFields = {
  type: DISCOUNT_TYPE.PERCENT,
  value: 10,
  maxDiscount: 50_000,
  minOrderAmount: null,
  productCodes: null,
  startsAt: new Date("2026-12-19T17:00:00Z"),
  endsAt: null,
  maxRedemptions: 100,
  perUserLimit: 1,
  active: true,
};

function promoCodes() {
  return getAdminDb().collection("promoCodes");
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(promoCodes());
});

describe("promo code repository on the emulator", () => {
  it("creates a code with no redemptions, dates as Timestamps, and never overwrites one", async () => {
    await expect(createPromoCode("TET2027", FIELDS)).resolves.toBe("created");
    await expect(createPromoCode("TET2027", { ...FIELDS, value: 50 })).resolves.toBe("already_exists");

    const promo = await getPromoCode("TET2027");
    expect(promo).toMatchObject({ code: "TET2027", value: 10, redemptionCount: 0, endsAt: null });
    expect(promo?.startsAt?.toDate()).toEqual(FIELDS.startsAt);
    expect(promo?.createdAt).toBeInstanceOf(Timestamp);
  });

  it("replaces the terms but keeps the redemption count", async () => {
    await createPromoCode("TET2027", FIELDS);
    await promoCodes().doc("TET2027").update({ redemptionCount: 7 });

    await expect(
      updatePromoCode("TET2027", { ...FIELDS, type: DISCOUNT_TYPE.FIXED, value: 30_000, maxDiscount: null, startsAt: null }),
    ).resolves.toBe("updated");

    await expect(getPromoCode("TET2027")).resolves.toMatchObject({
      type: DISCOUNT_TYPE.FIXED,
      value: 30_000,
      maxDiscount: null,
      startsAt: null,
      redemptionCount: 7,
    });
  });

  it("turns a code off without touching its terms", async () => {
    await createPromoCode("TET2027", FIELDS);

    await updatePromoCode("TET2027", { active: false });

    await expect(getPromoCode("TET2027")).resolves.toMatchObject({ active: false, value: 10, perUserLimit: 1 });
  });

  it("does not create a code when updating a missing or invalid one", async () => {
    await expect(updatePromoCode("MISSING", { active: false })).resolves.toBe("not_found");
    await expect(updatePromoCode("a/b", { active: false })).resolves.toBe("not_found");
    expect((await promoCodes().get()).size).toBe(0);
  });

  it("pages codes, newest first", async () => {
    for (const code of ["AAA", "BBB", "CCC"]) await createPromoCode(code, FIELDS);

    const first = await listPromoCodes({ limit: 2, after: null });
    expect(first.items.map((promo) => promo.id)).toEqual(["CCC", "BBB"]);
    expect(first.total).toBe(3);

    const second = await listPromoCodes({ limit: 2, after: first.nextCursor });
    expect(second.items.map((promo) => promo.id)).toEqual(["AAA"]);
    expect(second.nextCursor).toBeNull();
  });

  it("pages a code's redemptions, newest first, keyed by order code", async () => {
    await createPromoCode("TET2027", FIELDS);
    const redemptions = promoCodes().doc("TET2027").collection("redemptions");
    for (const [index, orderCode] of ["DH00000001", "DH00000002", "DH00000003"].entries()) {
      await redemptions
        .doc(orderCode)
        .set({ userId: `user-${index}`, discount: 10_000, createdAt: Timestamp.fromMillis(1_800_000_000_000 + index) });
    }

    const first = await listRedemptions("TET2027", { limit: 2, after: null });
    expect(first.items.map((redemption) => redemption.id)).toEqual(["DH00000003", "DH00000002"]);
    expect(first.items[0]).toMatchObject({ userId: "user-2", discount: 10_000 });
    expect(first.total).toBe(3);

    const second = await listRedemptions("TET2027", { limit: 2, after: first.nextCursor });
    expect(second.items.map((redemption) => redemption.id)).toEqual(["DH00000001"]);
  });
});
