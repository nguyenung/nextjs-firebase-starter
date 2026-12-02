import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { createOrder, getOrderByCode, updateOrderInTransaction } from "@/lib/db/order-repository";
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_JOB_STATUS,
  NOTIFICATION_TEMPLATE,
  ORDER_STATUS,
} from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { enqueueNotification, type NotificationRequest } from "@/lib/notifications/outbox";

const ORDER_CODE = "DH-OUTBOX-1";

const request: NotificationRequest = {
  id: `payment_received_${ORDER_CODE}`,
  channel: NOTIFICATION_CHANNEL.EMAIL,
  template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
  to: "a@example.com",
  data: { orderCode: ORDER_CODE, amount: 199000 },
};

async function getJob(id: string) {
  // Read directly: the job repository has no single-job read method
  return (await getAdminDb().collection("notificationJobs").doc(id).get()).data();
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  const db = getAdminDb();
  await Promise.all([db.recursiveDelete(db.collection("orders")), db.recursiveDelete(db.collection("notificationJobs"))]);

  await createOrder({ orderCode: ORDER_CODE, userId: "user-1", productCode: "basic", productName: "Gói cơ bản", listPrice: 199000, productDiscount: 0, promoCode: null, promoDiscount: 0, amount: 199000 });
});

describe("outbox on the emulator", () => {
  it("stores the job together with the change it reports", async () => {
    await getAdminDb().runTransaction(async (tx) => {
      updateOrderInTransaction(tx, ORDER_CODE, { status: ORDER_STATUS.PAID, paidAt: Timestamp.now() });
      enqueueNotification(tx, request);
    });

    await expect(getOrderByCode(ORDER_CODE)).resolves.toMatchObject({ status: ORDER_STATUS.PAID });
    const job = await getJob(request.id);
    expect(job).toMatchObject({
      channel: NOTIFICATION_CHANNEL.EMAIL,
      template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
      to: "a@example.com",
      data: { orderCode: ORDER_CODE, amount: 199000 },
      status: NOTIFICATION_JOB_STATUS.QUEUED,
      attemptCount: 0,
    });
    expect(job?.nextAttemptAt).toBeInstanceOf(Timestamp);
  });

  it("stores no job when the transaction fails", async () => {
    await expect(
      getAdminDb().runTransaction(async (tx) => {
        updateOrderInTransaction(tx, ORDER_CODE, { status: ORDER_STATUS.PAID });
        enqueueNotification(tx, request);
        throw new Error("payment processing failed");
      }),
    ).rejects.toThrow("payment processing failed");

    await expect(getJob(request.id)).resolves.toBeUndefined();
    await expect(getOrderByCode(ORDER_CODE)).resolves.toMatchObject({ status: ORDER_STATUS.PENDING });
  });

  it("fails the whole transaction when the same event is reported twice", async () => {
    await getAdminDb().runTransaction(async (tx) => {
      enqueueNotification(tx, request);
    });

    await expect(
      getAdminDb().runTransaction(async (tx) => {
        updateOrderInTransaction(tx, ORDER_CODE, { status: ORDER_STATUS.PAID });
        enqueueNotification(tx, { ...request, to: "other@example.com" });
      }),
    ).rejects.toThrow();

    await expect(getJob(request.id)).resolves.toMatchObject({ to: "a@example.com" });
    await expect(getOrderByCode(ORDER_CODE)).resolves.toMatchObject({ status: ORDER_STATUS.PENDING });
  });
});
