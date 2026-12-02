import { createHmac } from "node:crypto";

import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/webhooks/sepay/route";
import { createOrder, getOrderByCode } from "@/lib/db/order-repository";
import { NOTIFICATION_JOB_STATUS, ORDER_STATUS, USER_ROLE } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { processNotificationJobs } from "@/lib/notifications/processor";

// The whole payment flow without mocks: signed request → route → processor → Firestore → outbox →
// notification processor. Set before the env is first read (it is parsed once and cached).
const SECRET = "e2e-webhook-secret";
vi.stubEnv("SEPAY_WEBHOOK_SECRET", SECRET);

const ORDER_CODE = "DH00000777";
const COLLECTIONS = ["orders", "users", "settings", "paymentTransactions", "notificationJobs", "adminNotifications"];
const DRY_RUN = { email: null, message: null };

/** A webhook call signed the way SePay signs it. */
function sepayRequest(payload: { id: number; transferAmount: number }) {
  const body = JSON.stringify({
    gateway: "MBBank",
    transactionDate: "2026-11-30 10:15:00",
    accountNumber: "0123456789",
    code: null,
    content: `MBVCB.123.${ORDER_CODE}.CT tu 0987`,
    transferType: "in",
    accumulated: 0,
    referenceCode: "FT26334000001",
    description: "",
    ...payload,
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", SECRET).update(`${timestamp}.${body}`).digest("hex");

  return new Request("http://localhost/api/webhooks/sepay", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-sepay-timestamp": timestamp,
      "x-sepay-signature": `sha256=${signature}`,
    },
    body,
  });
}

async function jobs() {
  const snapshot = await getAdminDb().collection("notificationJobs").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, status: doc.data().status as string }));
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await Promise.all(COLLECTIONS.map((name) => getAdminDb().recursiveDelete(getAdminDb().collection(name))));

  await getAdminDb()
    .collection("users")
    .doc("user-1")
    .set({ email: "an@example.com", name: "An", role: USER_ROLE.USER, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
  await createOrder({ orderCode: ORDER_CODE, userId: "user-1", productCode: "basic", productName: "Gói cơ bản", listPrice: 199_000, productDiscount: 0, promoCode: null, promoDiscount: 0, amount: 199_000 });
});

describe("SePay payment flow on the emulator", () => {
  it("pays the order from a signed webhook, and the queued notifications render", async () => {
    const response = await POST(sepayRequest({ id: 5001, transferAmount: 199_000 }));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('{"success":true}');
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 199_000, status: ORDER_STATUS.PAID });

    // Dry-run renders each job's template, so invalid job data would fail the job here
    await expect(processNotificationJobs(DRY_RUN)).resolves.toMatchObject({ claimed: 2, dryRun: 2, failed: 0 });
    expect(await jobs()).toEqual(
      expect.arrayContaining([
        { id: "payment_received_5001", status: NOTIFICATION_JOB_STATUS.DRY_RUN },
        { id: "admin_payment_received_5001", status: NOTIFICATION_JOB_STATUS.DRY_RUN },
      ]),
    );
  });

  it("completes an order paid in two transfers", async () => {
    await POST(sepayRequest({ id: 5002, transferAmount: 100_000 }));
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 100_000, status: ORDER_STATUS.PARTIAL });

    await POST(sepayRequest({ id: 5003, transferAmount: 99_000 }));
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 199_000, status: ORDER_STATUS.PAID });

    await expect(processNotificationJobs(DRY_RUN)).resolves.toMatchObject({ claimed: 4, dryRun: 4, failed: 0 });
  });

  it("acknowledges a retried webhook without applying it twice", async () => {
    const first = await POST(sepayRequest({ id: 5004, transferAmount: 199_000 }));
    const retry = await POST(sepayRequest({ id: 5004, transferAmount: 199_000 }));

    expect([first.status, retry.status]).toEqual([200, 200]);
    await expect(retry.json()).resolves.toEqual({ success: true });
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ paidAmount: 199_000 });
    expect(await jobs()).toHaveLength(2);
  });
});
