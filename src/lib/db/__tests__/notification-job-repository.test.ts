import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createNotificationJobInTransaction } from "@/lib/db/notification-job-repository";
import { NOTIFICATION_CHANNEL, NOTIFICATION_JOB_STATUS, NOTIFICATION_TEMPLATE } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

vi.mock("@/lib/firebase/admin", () => ({ getAdminDb: vi.fn() }));

const docRef = { id: "job-ref" };
const collection = { doc: vi.fn(() => docRef) };
const db = { collection: vi.fn(() => collection) };
const tx = { create: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAdminDb).mockReturnValue(db as unknown as ReturnType<typeof getAdminDb>);
});

describe("createNotificationJobInTransaction", () => {
  it("creates notificationJobs/{jobId} through the transaction", () => {
    const job = {
      channel: NOTIFICATION_CHANNEL.EMAIL,
      template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
      to: "a@example.com",
      data: { orderCode: "DH1" },
      status: NOTIFICATION_JOB_STATUS.QUEUED,
      attemptCount: 0,
      nextAttemptAt: FieldValue.serverTimestamp(),
      lockedUntil: null,
      lastError: null,
      sentAt: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    createNotificationJobInTransaction(tx as unknown as Transaction, "payment_received_DH1", job);

    expect(db.collection).toHaveBeenCalledWith("notificationJobs");
    expect(collection.doc).toHaveBeenCalledWith("payment_received_DH1");
    expect(tx.create).toHaveBeenCalledWith(docRef, job);
  });
});
