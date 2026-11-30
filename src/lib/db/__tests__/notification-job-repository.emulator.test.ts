import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import {
  claimDueNotificationJobs,
  listNotificationJobsByOrder,
  markNotificationJobFailed,
  markNotificationJobSent,
  scheduleNotificationJobRetry,
} from "@/lib/db/notification-job-repository";
import { NOTIFICATION_CHANNEL, NOTIFICATION_JOB_STATUS, NOTIFICATION_TEMPLATE, type NotificationJobStatus } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const LEASE_MS = 120_000;

function jobs() {
  return getAdminDb().collection("notificationJobs");
}

async function seedJob(id: string, status: NotificationJobStatus, nextAttemptAtOffsetMs: number) {
  await jobs()
    .doc(id)
    .set({
      channel: NOTIFICATION_CHANNEL.EMAIL,
      template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
      to: "a@example.com",
      data: { orderCode: id, amount: 1000 },
      status,
      attemptCount: 0,
      nextAttemptAt: Timestamp.fromMillis(Date.now() + nextAttemptAtOffsetMs),
      lastError: null,
      sentAt: null,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
}

async function getJob(id: string) {
  return (await jobs().doc(id).get()).data();
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(jobs());
});

describe("notification job repository on the emulator", () => {
  it("claims due jobs only, oldest first, and leases them", async () => {
    await seedJob("due-late", NOTIFICATION_JOB_STATUS.QUEUED, -1_000);
    await seedJob("due-early", NOTIFICATION_JOB_STATUS.QUEUED, -60_000);
    await seedJob("not-yet", NOTIFICATION_JOB_STATUS.QUEUED, 60_000);
    await seedJob("done", NOTIFICATION_JOB_STATUS.SENT, -60_000);
    await seedJob("given-up", NOTIFICATION_JOB_STATUS.FAILED, -60_000);

    const before = Date.now();
    const claimed = await claimDueNotificationJobs(10, LEASE_MS);

    expect(claimed.map((job) => job.id).sort()).toEqual(["due-early", "due-late"]);
    const stored = await getJob("due-early");
    expect(stored).toMatchObject({ status: NOTIFICATION_JOB_STATUS.PROCESSING, attemptCount: 1 });
    expect(stored?.nextAttemptAt.toMillis()).toBeGreaterThanOrEqual(before + LEASE_MS);
    expect(claimed.find((job) => job.id === "due-early")).toMatchObject({ attemptCount: 1 });
  });

  it("respects the limit, taking the oldest jobs", async () => {
    await seedJob("a", NOTIFICATION_JOB_STATUS.QUEUED, -3_000);
    await seedJob("b", NOTIFICATION_JOB_STATUS.QUEUED, -2_000);
    await seedJob("c", NOTIFICATION_JOB_STATUS.QUEUED, -1_000);

    const claimed = await claimDueNotificationJobs(2, LEASE_MS);

    expect(claimed.map((job) => job.id).sort()).toEqual(["a", "b"]);
  });

  it("does not claim a leased job again until its lease expires", async () => {
    await seedJob("job", NOTIFICATION_JOB_STATUS.QUEUED, -1_000);
    await claimDueNotificationJobs(10, LEASE_MS);

    await expect(claimDueNotificationJobs(10, LEASE_MS)).resolves.toEqual([]);

    // Simulate a crashed run: the lease ran out while the job was still processing
    await jobs().doc("job").update({ nextAttemptAt: Timestamp.fromMillis(Date.now() - 1_000) });
    const reclaimed = await claimDueNotificationJobs(10, LEASE_MS);
    expect(reclaimed).toMatchObject([{ id: "job", attemptCount: 2 }]);
  });

  it("lets only one of two overlapping runs claim a job", async () => {
    await seedJob("job", NOTIFICATION_JOB_STATUS.QUEUED, -1_000);

    const [first, second] = await Promise.all([
      claimDueNotificationJobs(10, LEASE_MS),
      claimDueNotificationJobs(10, LEASE_MS),
    ]);

    expect(first.length + second.length).toBe(1);
    await expect(getJob("job")).resolves.toMatchObject({ attemptCount: 1 });
  });

  it("records the outcome of an attempt", async () => {
    await seedJob("sent", NOTIFICATION_JOB_STATUS.PROCESSING, 60_000);
    await seedJob("retry", NOTIFICATION_JOB_STATUS.PROCESSING, 60_000);
    await seedJob("failed", NOTIFICATION_JOB_STATUS.PROCESSING, 60_000);
    const retryAt = Timestamp.fromMillis(Date.now() + 300_000);

    await markNotificationJobSent("sent");
    await scheduleNotificationJobRetry("retry", "rate limited", retryAt);
    await markNotificationJobFailed("failed", "bad address");

    const sent = await getJob("sent");
    expect(sent).toMatchObject({ status: NOTIFICATION_JOB_STATUS.SENT, lastError: null });
    expect(sent?.sentAt).toBeInstanceOf(Timestamp);
    await expect(getJob("retry")).resolves.toMatchObject({
      status: NOTIFICATION_JOB_STATUS.QUEUED,
      lastError: "rate limited",
      nextAttemptAt: retryAt,
    });
    await expect(getJob("failed")).resolves.toMatchObject({
      status: NOTIFICATION_JOB_STATUS.FAILED,
      lastError: "bad address",
    });
  });

  it("lists an order's jobs by data.orderCode, oldest first", async () => {
    // seedJob stores the job id as data.orderCode
    await seedJob("DH-JOB-B", NOTIFICATION_JOB_STATUS.SENT, 0);
    await seedJob("DH-JOB-A", NOTIFICATION_JOB_STATUS.QUEUED, 0);
    await jobs().doc("DH-JOB-A").update({ createdAt: Timestamp.fromMillis(1_000) });
    await jobs().doc("DH-JOB-B").update({ "data.orderCode": "DH-JOB-A", createdAt: Timestamp.fromMillis(2_000) });

    const listed = await listNotificationJobsByOrder("DH-JOB-A");

    expect(listed.map((job) => job.id)).toEqual(["DH-JOB-A", "DH-JOB-B"]);
    expect(listed[1].status).toBe(NOTIFICATION_JOB_STATUS.SENT);
  });
});
