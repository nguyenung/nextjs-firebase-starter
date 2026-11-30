import "server-only";

import { FieldValue, Timestamp, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { NOTIFICATION_JOB_STATUS, type NotificationJobDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const NOTIFICATION_JOBS_COLLECTION = "notificationJobs";

export type NotificationJob = NotificationJobDocument & { id: string };

export type ClaimedNotificationJob = NotificationJob;

function notificationJobsCollection() {
  return getAdminDb().collection(NOTIFICATION_JOBS_COLLECTION);
}

function notificationJobRef(jobId: string) {
  return notificationJobsCollection().doc(jobId);
}

/**
 * Notifications queued for an order (every template stores `data.orderCode`), oldest first.
 * Sorted here rather than by Firestore: an order has only a few, and the query stays on the
 * automatic single-field index.
 */
export async function listNotificationJobsByOrder(orderCode: string): Promise<NotificationJob[]> {
  const snapshot = await notificationJobsCollection().where("data.orderCode", "==", orderCode).get();
  // Only the server writes `notificationJobs`, so the stored shape is trusted
  return snapshot.docs
    .map((doc) => ({ ...(doc.data() as NotificationJobDocument), id: doc.id }))
    .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis());
}

/** Creates `notificationJobs/{jobId}`; the transaction fails if the job already exists. */
export function createNotificationJobInTransaction(
  tx: Transaction,
  jobId: string,
  job: WithFieldValue<NotificationJobDocument>,
): void {
  tx.create(notificationJobRef(jobId), job);
}

/**
 * Claims up to `limit` due jobs: queued jobs whose `nextAttemptAt` has passed, and processing jobs
 * whose lease expired (the run that claimed them crashed). Each claim is its own transaction that
 * re-checks the job, so overlapping runs never claim the same job. A claimed job is `processing`,
 * has `attemptCount` incremented, and `nextAttemptAt` moved to the end of the lease.
 * Needs the composite index `notificationJobs (status, nextAttemptAt)`.
 */
export async function claimDueNotificationJobs(limit: number, leaseMs: number): Promise<ClaimedNotificationJob[]> {
  const db = getAdminDb();
  const claimableStatuses = [NOTIFICATION_JOB_STATUS.QUEUED, NOTIFICATION_JOB_STATUS.PROCESSING];
  const snapshot = await notificationJobsCollection()
    .where("status", "in", claimableStatuses)
    .where("nextAttemptAt", "<=", Timestamp.now())
    .orderBy("nextAttemptAt")
    .limit(limit)
    .get();

  const claimed = await Promise.all(
    snapshot.docs.map((candidate) =>
      db.runTransaction(async (tx) => {
        const fresh = await tx.get(candidate.ref);
        // Only the server writes `notificationJobs`, so the stored shape is trusted
        const job = fresh.data() as NotificationJobDocument | undefined;
        const now = Timestamp.now();
        // Another run claimed or finished it after our query
        if (!job || !claimableStatuses.some((status) => status === job.status) || job.nextAttemptAt.toMillis() > now.toMillis()) {
          return null;
        }

        const patch = {
          status: NOTIFICATION_JOB_STATUS.PROCESSING,
          attemptCount: job.attemptCount + 1,
          nextAttemptAt: Timestamp.fromMillis(now.toMillis() + leaseMs),
        };
        tx.update(candidate.ref, { ...patch, updatedAt: FieldValue.serverTimestamp() });
        return { ...job, ...patch, id: candidate.id };
      }),
    ),
  );

  return claimed.filter((job) => job !== null);
}

export async function markNotificationJobSent(jobId: string): Promise<void> {
  await notificationJobRef(jobId).update({
    status: NOTIFICATION_JOB_STATUS.SENT,
    lastError: null,
    sentAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export async function markNotificationJobDryRun(jobId: string): Promise<void> {
  await notificationJobRef(jobId).update({
    status: NOTIFICATION_JOB_STATUS.DRY_RUN,
    lastError: null,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/** Puts the job back in the queue until `nextAttemptAt`. */
export async function scheduleNotificationJobRetry(jobId: string, error: string, nextAttemptAt: Timestamp): Promise<void> {
  await notificationJobRef(jobId).update({
    status: NOTIFICATION_JOB_STATUS.QUEUED,
    lastError: error,
    nextAttemptAt,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export async function markNotificationJobFailed(jobId: string, error: string): Promise<void> {
  await notificationJobRef(jobId).update({
    status: NOTIFICATION_JOB_STATUS.FAILED,
    lastError: error,
    updatedAt: FieldValue.serverTimestamp(),
  });
}
