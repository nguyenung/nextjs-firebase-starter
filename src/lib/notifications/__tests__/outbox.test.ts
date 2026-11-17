import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createNotificationJobInTransaction } from "@/lib/db/notification-job-repository";
import { NOTIFICATION_CHANNEL, NOTIFICATION_JOB_STATUS, NOTIFICATION_TEMPLATE } from "@/lib/db/types";
import { enqueueNotification } from "@/lib/notifications/outbox";

vi.mock("@/lib/db/notification-job-repository", () => ({ createNotificationJobInTransaction: vi.fn() }));

const tx = {} as Transaction;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("enqueueNotification", () => {
  it("writes a queued job with the given id inside the transaction", () => {
    enqueueNotification(tx, {
      id: "payment_received_DH1",
      channel: NOTIFICATION_CHANNEL.EMAIL,
      template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
      to: "a@example.com",
      data: { orderCode: "DH1", amount: 199000 },
    });

    expect(createNotificationJobInTransaction).toHaveBeenCalledWith(tx, "payment_received_DH1", {
      channel: NOTIFICATION_CHANNEL.EMAIL,
      template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
      to: "a@example.com",
      data: { orderCode: "DH1", amount: 199000 },
      status: NOTIFICATION_JOB_STATUS.QUEUED,
      attemptCount: 0,
      nextAttemptAt: FieldValue.serverTimestamp(),
      lockedUntil: null,
      lastError: null,
      sentAt: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  it("keeps a null recipient for the admin message channel", () => {
    enqueueNotification(tx, {
      id: "admin_payment_received_DH1",
      channel: NOTIFICATION_CHANNEL.MESSAGE,
      template: NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED,
      to: null,
      data: { orderCode: "DH1" },
    });

    expect(createNotificationJobInTransaction).toHaveBeenCalledWith(
      tx,
      "admin_payment_received_DH1",
      expect.objectContaining({ channel: NOTIFICATION_CHANNEL.MESSAGE, to: null }),
    );
  });
});
