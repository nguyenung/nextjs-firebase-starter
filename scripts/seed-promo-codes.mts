/**
 * Creates sample promo codes in the local Firestore emulator, one per rule worth trying at
 * checkout. Emulator only: it refuses to run against a real project. Safe to run again: codes that
 * already exist are left as they are (redemptions included).
 *
 *   pnpm seed:promo-codes
 *
 * Runs on Node's built-in TypeScript support, so it uses relative imports and plain `process.env`
 * (loaded from .env.local by `--env-file`) instead of the app's `@/` aliases and env helpers.
 */
import { initializeApp } from "firebase-admin/app";
import { FieldValue, Timestamp, getFirestore, type WithFieldValue } from "firebase-admin/firestore";

import { DISCOUNT_TYPE, PROMO_CODE_PATTERN, type PromoCodeDocument } from "../src/lib/db/types.ts";
import { assertLocalEnv } from "./lib/local-env.mts";

type SeedPromoCode = Partial<Omit<PromoCodeDocument, "createdAt" | "updatedAt" | "redemptionCount">> &
  Pick<PromoCodeDocument, "type" | "value"> & { code: string; note: string };

const DAY_MS = 24 * 60 * 60 * 1000;

const PROMO_CODES: SeedPromoCode[] = [
  { code: "WELCOME10", note: "10% off, at most 50.000đ", type: DISCOUNT_TYPE.PERCENT, value: 10, maxDiscount: 50_000 },
  { code: "SAVE50K", note: "50.000đ off orders from 200.000đ", type: DISCOUNT_TYPE.FIXED, value: 50_000, minOrderAmount: 200_000 },
  { code: "PROONLY", note: "20% off the `pro` product only", type: DISCOUNT_TYPE.PERCENT, value: 20, productCodes: ["pro"] },
  { code: "ONCE", note: "30.000đ off, once per user", type: DISCOUNT_TYPE.FIXED, value: 30_000, perUserLimit: 1 },
  { code: "LIMITED2", note: "15% off, two orders in total", type: DISCOUNT_TYPE.PERCENT, value: 15, maxRedemptions: 2 },
  {
    code: "EXPIRED",
    note: "ended yesterday",
    type: DISCOUNT_TYPE.PERCENT,
    value: 10,
    endsAt: Timestamp.fromMillis(Date.now() - DAY_MS),
  },
  { code: "TOOMUCH", note: "rejected on `basic` (would leave less than the minimum), fine on `pro`", type: DISCOUNT_TYPE.FIXED, value: 195_000 },
  { code: "OFF", note: "turned off", type: DISCOUNT_TYPE.PERCENT, value: 10, active: false },
];

const { projectId, emulatorHost } = assertLocalEnv();
const db = getFirestore(initializeApp({ projectId }));

for (const { code, note, ...terms } of PROMO_CODES) {
  if (!PROMO_CODE_PATTERN.test(code)) throw new Error(`Invalid promo code "${code}"`);
  const ref = db.collection("promoCodes").doc(code);
  if ((await ref.get()).exists) {
    console.log(`Skipped promoCodes/${code}: already exists`);
    continue;
  }
  const data: WithFieldValue<PromoCodeDocument> = {
    maxDiscount: null,
    minOrderAmount: null,
    productCodes: null,
    startsAt: null,
    endsAt: null,
    maxRedemptions: null,
    perUserLimit: null,
    active: true,
    ...terms,
    redemptionCount: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  await ref.create(data);
  console.log(`Created promoCodes/${code}: ${note}`);
}
console.log(`Done (${projectId} on ${emulatorHost}).`);
