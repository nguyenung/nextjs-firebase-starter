import "server-only";

import { FieldValue, type Transaction } from "firebase-admin/firestore";

import { createNotificationJobInTransaction } from "@/lib/db/notification-job-repository";
import { NOTIFICATION_JOB_STATUS, type NotificationJobDocument } from "@/lib/db/types";

export type NotificationRequest = Pick<NotificationJobDocument, "channel" | "template" | "to" | "data"> & {
  /**
   * Deterministic id derived from the event, e.g. `payment_received_DH123456`. Reporting the
   * same event twice then fails the transaction instead of sending a duplicate.
   */
  id: string;
};

/**
 * Queues a notification inside the caller's transaction, so it is stored only if the change it
 * reports is committed. Nothing is sent here: the cron processor delivers queued jobs.
 */
export function enqueueNotification(tx: Transaction, { id, ...request }: NotificationRequest): void {
  createNotificationJobInTransaction(tx, id, {
    ...request,
    status: NOTIFICATION_JOB_STATUS.QUEUED,
    attemptCount: 0,
    nextAttemptAt: FieldValue.serverTimestamp(),
    lockedUntil: null,
    lastError: null,
    sentAt: null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}
