import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { listOrderNotes } from "@/lib/db/order-note-repository";
import { createOrder, getOrderByCode } from "@/lib/db/order-repository";
import { getPaymentTransaction } from "@/lib/db/payment-transaction-repository";
import { ORDER_STATUS, PAYMENT_TRANSACTION_STATUS, USER_ROLE, type PaymentTransactionStatus } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { attachTransactionToOrder, ignoreTransaction } from "@/lib/payments/reconcile";

const ORDER_CODE = "DH00000888";
const ADMIN = { id: "admin-1", email: "admin@example.com" };
const COLLECTIONS = ["orders", "users", "settings", "paymentTransactions", "notificationJobs"];

async function seedTransfer(
  id: string,
  status: PaymentTransactionStatus = PAYMENT_TRANSACTION_STATUS.UNMATCHED,
  amount = 199_000,
) {
  const now = Timestamp.now();
  await getAdminDb().collection("paymentTransactions").doc(id).set({
    amount,
    content: "chuyen tien",
    code: null,
    orderCode: null,
    status,
    transactionDate: now,
    gateway: "MBBank",
    accountNumber: "0123",
    referenceCode: null,
    createdAt: now,
  });
}

async function jobIds() {
  return (await getAdminDb().collection("notificationJobs").get()).docs.map((doc) => doc.id).sort();
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await Promise.all(COLLECTIONS.map((name) => getAdminDb().recursiveDelete(getAdminDb().collection(name))));

  const now = Timestamp.now();
  await getAdminDb()
    .collection("users")
    .doc("user-1")
    .set({ email: "an@example.com", name: "An", role: USER_ROLE.USER, createdAt: now, updatedAt: now });
  await createOrder({ orderCode: ORDER_CODE, userId: "user-1", productCode: "basic", productName: "Gói cơ bản", listPrice: 199_000, productDiscount: 0, promoCode: null, promoDiscount: 0, amount: 199_000 });
});

describe("attachTransactionToOrder on the emulator", () => {
  it("applies the transfer like the webhook would, and records who did it", async () => {
    await seedTransfer("7001");

    await expect(
      attachTransactionToOrder({ sepayId: "7001", orderCode: ORDER_CODE, note: "Khách ghi sai nội dung", admin: ADMIN }),
    ).resolves.toEqual({ outcome: "attached", status: ORDER_STATUS.PAID });

    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 199_000, status: ORDER_STATUS.PAID });
    expect(await getPaymentTransaction("7001")).toMatchObject({
      status: PAYMENT_TRANSACTION_STATUS.MATCHED,
      orderCode: ORDER_CODE,
      resolution: { byId: "admin-1", byEmail: "admin@example.com", note: "Khách ghi sai nội dung" },
    });
    expect(await jobIds()).toEqual(["admin_payment_received_7001", "payment_received_7001"]);
    const notes = await listOrderNotes(ORDER_CODE);
    expect(notes[0].text).toContain("#7001");
    expect(notes[0].text).toContain("Khách ghi sai nội dung");
  });

  it("flags the order when the attached amount leaves it short", async () => {
    await seedTransfer("7002", PAYMENT_TRANSACTION_STATUS.UNMATCHED, 100_000);

    await attachTransactionToOrder({ sepayId: "7002", orderCode: ORDER_CODE, note: null, admin: ADMIN });

    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ status: ORDER_STATUS.PARTIAL, needsAttention: true });
  });

  it("never applies a transfer twice", async () => {
    await seedTransfer("7003");
    await attachTransactionToOrder({ sepayId: "7003", orderCode: ORDER_CODE, note: null, admin: ADMIN });

    await expect(
      attachTransactionToOrder({ sepayId: "7003", orderCode: ORDER_CODE, note: null, admin: ADMIN }),
    ).resolves.toEqual({ outcome: "not_unmatched" });
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 199_000 });
  });

  it("refuses a transfer the webhook already matched", async () => {
    await seedTransfer("7004", PAYMENT_TRANSACTION_STATUS.MATCHED);

    await expect(
      attachTransactionToOrder({ sepayId: "7004", orderCode: ORDER_CODE, note: null, admin: ADMIN }),
    ).resolves.toEqual({ outcome: "not_unmatched" });
  });

  it("reports an unknown order or transfer without writing", async () => {
    await seedTransfer("7005");

    await expect(
      attachTransactionToOrder({ sepayId: "7005", orderCode: "DH99999999", note: null, admin: ADMIN }),
    ).resolves.toEqual({ outcome: "order_not_found" });
    await expect(
      attachTransactionToOrder({ sepayId: "9999", orderCode: ORDER_CODE, note: null, admin: ADMIN }),
    ).resolves.toEqual({ outcome: "transaction_not_found" });
    expect(await getPaymentTransaction("7005")).toMatchObject({ status: PAYMENT_TRANSACTION_STATUS.UNMATCHED });
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 0 });
  });
});

describe("ignoreTransaction on the emulator", () => {
  it("settles the transfer with the reason, touching no order", async () => {
    await seedTransfer("7101");

    await expect(ignoreTransaction({ sepayId: "7101", note: "Chuyển nhầm, đã hoàn", admin: ADMIN })).resolves.toEqual({
      outcome: "ignored",
    });

    expect(await getPaymentTransaction("7101")).toMatchObject({
      status: PAYMENT_TRANSACTION_STATUS.IGNORED,
      resolution: { byId: "admin-1", note: "Chuyển nhầm, đã hoàn" },
    });
    expect(await jobIds()).toEqual([]);
  });

  it("refuses a transfer that is no longer unmatched", async () => {
    await seedTransfer("7102", PAYMENT_TRANSACTION_STATUS.IGNORED);

    await expect(ignoreTransaction({ sepayId: "7102", note: "x", admin: ADMIN })).resolves.toEqual({
      outcome: "not_unmatched",
    });
  });
});
