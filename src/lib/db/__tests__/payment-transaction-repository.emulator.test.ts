import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { listPaymentTransactionsByOrder } from "@/lib/db/payment-transaction-repository";
import { PAYMENT_TRANSACTION_STATUS } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

async function seed(id: string, orderCode: string | null, createdAtMs: number) {
  await getAdminDb()
    .collection("paymentTransactions")
    .doc(id)
    .set({
      amount: 1_000,
      orderCode,
      status: orderCode ? PAYMENT_TRANSACTION_STATUS.MATCHED : PAYMENT_TRANSACTION_STATUS.UNMATCHED,
      createdAt: Timestamp.fromMillis(createdAtMs),
    });
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(getAdminDb().collection("paymentTransactions"));
});

describe("listPaymentTransactionsByOrder on the emulator", () => {
  it("lists only the order's transfers, oldest first, with their SePay ids", async () => {
    await seed("200", "DH00000001", 2_000);
    await seed("100", "DH00000001", 1_000);
    await seed("300", "DH00000002", 1_500);
    await seed("400", null, 1_200);

    const transactions = await listPaymentTransactionsByOrder("DH00000001");

    expect(transactions.map((transaction) => transaction.id)).toEqual(["100", "200"]);
  });
});
