import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { createOrder, getOrderByCode } from "@/lib/db/order-repository";
import { updateSiteSettings } from "@/lib/db/settings-repository";
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_TEMPLATE,
  ORDER_STATUS,
  PAYMENT_TRANSACTION_STATUS,
  USER_ROLE,
} from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";
import type { SepayTransaction } from "@/lib/payments/sepay/parse";
import { processSepayTransaction } from "@/lib/payments/sepay/processor";

const ORDER_CODE = "DH00000042";
const COLLECTIONS = ["orders", "users", "settings", "paymentTransactions", "notificationJobs", "adminNotifications"];

let nextSepayId = 1000;

function transfer(overrides: Partial<SepayTransaction> = {}): SepayTransaction {
  return {
    id: String(nextSepayId++),
    transferType: "in",
    amount: 199_000,
    content: `CT DEN:0123 ${ORDER_CODE} chuyen tien`,
    code: null,
    transactionDate: new Date("2024-07-02T04:08:33Z"),
    gateway: "Vietcombank",
    accountNumber: "1017588888",
    referenceCode: "FT24012345678",
    ...overrides,
  };
}

async function seedUser(email: string | null = "an@example.com") {
  await getAdminDb()
    .collection("users")
    .doc("user-1")
    .set({ email, name: "An", role: USER_ROLE.USER, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
}

async function jobIds() {
  return (await getAdminDb().collection("notificationJobs").get()).docs.map((doc) => doc.id).sort();
}

async function adminNotification(sepayId: string) {
  return (await getAdminDb().collection("adminNotifications").doc(`payment_${sepayId}`).get()).data();
}

async function adminNotificationCount() {
  return (await getAdminDb().collection("adminNotifications").count().get()).data().count;
}

async function paymentTransaction(id: string) {
  return (await getAdminDb().collection("paymentTransactions").doc(id).get()).data();
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await Promise.all(COLLECTIONS.map((name) => getAdminDb().recursiveDelete(getAdminDb().collection(name))));

  await seedUser();
  await createOrder({ orderCode: ORDER_CODE, userId: "user-1", productCode: "basic", productName: "Gói cơ bản", listPrice: 199_000, productDiscount: 0, promoCode: null, promoDiscount: 0, amount: 199_000 });
});

describe("processSepayTransaction on the emulator", () => {
  it("marks an exactly paid order paid, records the transfer and queues both notifications", async () => {
    const payment = transfer();

    await expect(processSepayTransaction(payment)).resolves.toEqual({
      outcome: "matched",
      orderCode: ORDER_CODE,
      status: ORDER_STATUS.PAID,
    });

    const order = await getOrderByCode(ORDER_CODE);
    expect(order).toMatchObject({ paidAmount: 199_000, status: ORDER_STATUS.PAID, needsAttention: false });
    expect(order?.paidAt).toBeInstanceOf(Timestamp);

    expect(await paymentTransaction(payment.id)).toMatchObject({
      amount: 199_000,
      orderCode: ORDER_CODE,
      status: PAYMENT_TRANSACTION_STATUS.MATCHED,
      transactionDate: Timestamp.fromDate(payment.transactionDate!),
    });

    const jobs = getAdminDb().collection("notificationJobs");
    expect((await jobs.doc(`payment_received_${payment.id}`).get()).data()).toMatchObject({
      channel: NOTIFICATION_CHANNEL.EMAIL,
      template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
      to: "an@example.com",
      data: { orderCode: ORDER_CODE, amount: 199_000, name: "An" },
    });
    expect((await jobs.doc(`admin_payment_received_${payment.id}`).get()).data()).toMatchObject({
      channel: NOTIFICATION_CHANNEL.MESSAGE,
      to: null,
      data: { orderCode: ORDER_CODE, amount: 199_000, status: ORDER_STATUS.PAID, customer: "an@example.com" },
    });
  });

  it("notifies admins in the app about a matched payment", async () => {
    const payment = transfer({ amount: 100_000 });

    await processSepayTransaction(payment);

    expect(await adminNotification(payment.id)).toMatchObject({
      type: "payment_received",
      amount: 100_000,
      orderCode: ORDER_CODE,
      orderStatus: ORDER_STATUS.PARTIAL,
      customer: "an@example.com",
    });
  });

  it("notifies admins in the app even when email and Telegram are off", async () => {
    await updateSiteSettings({ sendUserPaymentEmail: false, sendAdminPaymentMessage: false });
    const payment = transfer();

    await processSepayTransaction(payment);

    expect(await adminNotification(payment.id)).toMatchObject({ type: "payment_received" });
  });

  it("accumulates a partial payment and its remainder, notifying for each", async () => {
    const first = transfer({ amount: 100_000 });
    const second = transfer({ amount: 99_000 });

    await expect(processSepayTransaction(first)).resolves.toMatchObject({ status: ORDER_STATUS.PARTIAL });
    const firstJob = await getAdminDb().collection("notificationJobs").doc(`admin_payment_received_${first.id}`).get();
    expect(firstJob.data()?.data).toMatchObject({ amount: 100_000, status: ORDER_STATUS.PARTIAL });
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 100_000, paidAt: null, needsAttention: true });

    await expect(processSepayTransaction(second)).resolves.toMatchObject({ status: ORDER_STATUS.PAID });
    // Paying the rest settles the order by itself; no admin needed
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({
      paidAmount: 199_000,
      status: ORDER_STATUS.PAID,
      needsAttention: false,
    });

    expect(await jobIds()).toHaveLength(4);
  });

  it("marks a larger payment overpaid", async () => {
    await expect(processSepayTransaction(transfer({ amount: 250_000 }))).resolves.toMatchObject({
      status: ORDER_STATUS.OVERPAID,
    });
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 250_000, needsAttention: true });
  });

  it("marks a payment rounded up within the tolerance overpaid without flagging it", async () => {
    await expect(processSepayTransaction(transfer({ amount: 200_000 }))).resolves.toMatchObject({
      status: ORDER_STATUS.OVERPAID,
    });
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({
      paidAmount: 200_000,
      status: ORDER_STATUS.OVERPAID,
      needsAttention: false,
    });
  });

  it("flags a handled order again when more money arrives", async () => {
    await processSepayTransaction(transfer({ amount: 250_000 }));
    // An admin marked the overpayment handled
    await getAdminDb().collection("orders").doc(ORDER_CODE).update({ needsAttention: false });

    await processSepayTransaction(transfer({ amount: 1_000 }));

    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 251_000, needsAttention: true });
  });

  it("applies a retried webhook only once", async () => {
    const payment = transfer();
    await processSepayTransaction(payment);

    await expect(processSepayTransaction(payment)).resolves.toEqual({ outcome: "duplicate" });
    expect(await adminNotificationCount()).toBe(1);
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 199_000, status: ORDER_STATUS.PAID });
    expect(await jobIds()).toHaveLength(2);
  });

  it("applies the same webhook delivered concurrently only once", async () => {
    const payment = transfer();

    const outcomes = await Promise.all([processSepayTransaction(payment), processSepayTransaction(payment)]);

    expect(outcomes.map((result) => result.outcome).sort()).toEqual(["duplicate", "matched"]);
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 199_000 });
  });

  it("prefers the code SePay extracted over the memo", async () => {
    await createOrder({ orderCode: "DH00000099", userId: "user-1", productCode: "basic", productName: "Gói cơ bản", listPrice: 199_000, productDiscount: 0, promoCode: null, promoDiscount: 0, amount: 199_000 });

    await expect(processSepayTransaction(transfer({ code: "DH00000099" }))).resolves.toMatchObject({
      orderCode: "DH00000099",
    });
  });

  it.each([
    ["no order code in the memo", { content: "chuyen tien" }, null],
    ["a code with no order", { content: "DH99999999" }, "DH99999999"],
  ])("records a transfer with %s as unmatched, without notifying", async (_, overrides, orderCode) => {
    const payment = transfer(overrides);

    await expect(processSepayTransaction(payment)).resolves.toEqual({ outcome: "unmatched", orderCode });
    expect(await paymentTransaction(payment.id)).toMatchObject({
      orderCode,
      status: PAYMENT_TRANSACTION_STATUS.UNMATCHED,
    });
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 0, status: ORDER_STATUS.PENDING });
    expect(await jobIds()).toEqual([]);
    expect(await adminNotification(payment.id)).toMatchObject({
      type: "payment_unmatched",
      amount: 199_000,
      orderCode,
      orderStatus: null,
    });
  });

  it("ignores an outgoing transfer without recording it", async () => {
    const payment = transfer({ transferType: "out" });

    await expect(processSepayTransaction(payment)).resolves.toEqual({ outcome: "ignored" });
    expect(await paymentTransaction(payment.id)).toBeUndefined();
    expect(await adminNotificationCount()).toBe(0);
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 0 });
  });

  it("uses the arrival time when SePay sent no date", async () => {
    const payment = transfer({ transactionDate: null });
    const before = Date.now();

    await processSepayTransaction(payment);

    expect((await paymentTransaction(payment.id))?.transactionDate.toMillis()).toBeGreaterThanOrEqual(before - 1000);
  });

  it("skips notifications turned off in the settings, still applying the payment", async () => {
    await updateSiteSettings({ sendUserPaymentEmail: false, sendAdminPaymentMessage: false });

    await expect(processSepayTransaction(transfer())).resolves.toMatchObject({ status: ORDER_STATUS.PAID });
    expect(await jobIds()).toEqual([]);
  });

  it("keeps the admin message when only the user email is off", async () => {
    await updateSiteSettings({ sendUserPaymentEmail: false });
    const payment = transfer();

    await processSepayTransaction(payment);

    expect(await jobIds()).toEqual([`admin_payment_received_${payment.id}`]);
    const job = await getAdminDb().collection("notificationJobs").doc(`admin_payment_received_${payment.id}`).get();
    expect(job.data()?.data).toMatchObject({ customer: "an@example.com" });
  });

  it("skips the user email when the user has no email address", async () => {
    await seedUser(null);
    const payment = transfer();

    await processSepayTransaction(payment);

    expect(await jobIds()).toEqual([`admin_payment_received_${payment.id}`]);
  });
});
