import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { countOrdersByStatus, createOrder } from "@/lib/db/order-repository";
import {
  countUnmatchedPaymentTransactions,
  sumMatchedPaymentAmount,
} from "@/lib/db/payment-transaction-repository";
import {
  ORDER_STATUS,
  PAYMENT_TRANSACTION_STATUS,
  USER_ROLE,
  type OrderStatus,
  type PaymentTransactionStatus,
} from "@/lib/db/types";
import { countUsers } from "@/lib/db/user-repository";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const COLLECTIONS = ["orders", "users", "paymentTransactions"];
const SINCE = new Date("2026-11-01T00:00:00Z");
const BEFORE = Timestamp.fromDate(new Date("2026-10-15T00:00:00Z"));
const AFTER = Timestamp.fromDate(new Date("2026-11-15T00:00:00Z"));

async function seedOrder(orderCode: string, status: OrderStatus, createdAt = AFTER) {
  await createOrder({ orderCode, userId: "user-1", productCode: "basic", productName: "Gói cơ bản", listPrice: 199_000, productDiscount: 0, promoCode: null, promoDiscount: 0, amount: 199_000 });
  await getAdminDb().collection("orders").doc(orderCode).update({ status, createdAt });
}

async function seedTransaction(id: string, status: PaymentTransactionStatus, amount: number, createdAt = AFTER) {
  await getAdminDb().collection("paymentTransactions").doc(id).set({ amount, status, createdAt });
}

async function seedUser(id: string, createdAt = AFTER) {
  await getAdminDb()
    .collection("users")
    .doc(id)
    .set({ email: null, name: null, role: USER_ROLE.USER, createdAt, updatedAt: createdAt });
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await Promise.all(COLLECTIONS.map((name) => getAdminDb().recursiveDelete(getAdminDb().collection(name))));
});

describe("admin stats on the emulator", () => {
  it("reports zeros for an empty database", async () => {
    await expect(countOrdersByStatus(null)).resolves.toEqual({ pending: 0, partial: 0, paid: 0, overpaid: 0 });
    await expect(sumMatchedPaymentAmount(null)).resolves.toBe(0);
    await expect(countUnmatchedPaymentTransactions()).resolves.toBe(0);
    await expect(countUsers(null)).resolves.toBe(0);
  });

  it("counts orders by status, all time or created since a date", async () => {
    await seedOrder("DH-S-1", ORDER_STATUS.PENDING);
    await seedOrder("DH-S-2", ORDER_STATUS.PENDING, BEFORE);
    await seedOrder("DH-S-3", ORDER_STATUS.PARTIAL);
    await seedOrder("DH-S-4", ORDER_STATUS.PAID);
    await seedOrder("DH-S-5", ORDER_STATUS.OVERPAID, BEFORE);

    await expect(countOrdersByStatus(null)).resolves.toEqual({ pending: 2, partial: 1, paid: 1, overpaid: 1 });
    await expect(countOrdersByStatus(SINCE)).resolves.toEqual({ pending: 1, partial: 1, paid: 1, overpaid: 0 });
  });

  it("sums matched transfers since a date, and counts all unmatched ones", async () => {
    await seedTransaction("1", PAYMENT_TRANSACTION_STATUS.MATCHED, 199_000);
    await seedTransaction("2", PAYMENT_TRANSACTION_STATUS.MATCHED, 100_000, BEFORE);
    await seedTransaction("3", PAYMENT_TRANSACTION_STATUS.UNMATCHED, 50_000);
    await seedTransaction("4", PAYMENT_TRANSACTION_STATUS.UNMATCHED, 50_000, BEFORE);

    await expect(sumMatchedPaymentAmount(null)).resolves.toBe(299_000);
    await expect(sumMatchedPaymentAmount(SINCE)).resolves.toBe(199_000);
    // Open work: counted whenever it arrived
    await expect(countUnmatchedPaymentTransactions()).resolves.toBe(2);
  });

  it("counts users, all time or signed up since a date", async () => {
    await seedUser("a");
    await seedUser("b", BEFORE);

    await expect(countUsers(null)).resolves.toBe(2);
    await expect(countUsers(SINCE)).resolves.toBe(1);
  });
});
