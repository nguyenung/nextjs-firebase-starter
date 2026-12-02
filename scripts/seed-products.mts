/**
 * Creates the sample products in the local Firestore emulator. Emulator only: it refuses to run
 * against a real project. Safe to run again: products that already exist are left as they are.
 *
 *   pnpm seed:products
 *
 * The home page caches its product list, so a running dev server may keep showing the old list
 * until that cache expires or the server restarts.
 * Runs on Node's built-in TypeScript support, so it uses relative imports and plain `process.env`
 * (loaded from .env.local by `--env-file`) instead of the app's `@/` aliases and env helpers.
 */
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore, type WithFieldValue } from "firebase-admin/firestore";

import { PRODUCT_CODE_PATTERN, type ProductDocument } from "../src/lib/db/types.ts";
import { assertLocalEnv } from "./lib/local-env.mts";

type SeedProduct = Pick<ProductDocument, "name" | "description" | "price" | "sortOrder"> & { code: string };

const PRODUCTS: SeedProduct[] = [
  {
    code: "basic",
    name: "Gói cơ bản",
    description: "Gói mẫu để thử luồng thanh toán.",
    price: 199_000,
    sortOrder: 10,
  },
  {
    code: "pro",
    name: "Gói nâng cao",
    description: "Gói mẫu thứ hai, giá cao hơn.",
    price: 499_000,
    sortOrder: 20,
  },
];

const { projectId, emulatorHost } = assertLocalEnv();
const db = getFirestore(initializeApp({ projectId }));

for (const { code, ...fields } of PRODUCTS) {
  if (!PRODUCT_CODE_PATTERN.test(code)) throw new Error(`Invalid product code "${code}"`);
  const ref = db.collection("products").doc(code);
  if ((await ref.get()).exists) {
    console.log(`Skipped products/${code}: already exists`);
    continue;
  }
  const data: WithFieldValue<ProductDocument> = {
    ...fields,
    active: true,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  await ref.create(data);
  console.log(`Created products/${code}`);
}
console.log(`Done (${projectId} on ${emulatorHost}).`);
