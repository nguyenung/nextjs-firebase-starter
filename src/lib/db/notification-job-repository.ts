import "server-only";

import type { Transaction, WithFieldValue } from "firebase-admin/firestore";

import type { NotificationJobDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const NOTIFICATION_JOBS_COLLECTION = "notificationJobs";

function notificationJobRef(jobId: string) {
  return getAdminDb().collection(NOTIFICATION_JOBS_COLLECTION).doc(jobId);
}

/** Creates `notificationJobs/{jobId}`; the transaction fails if the job already exists. */
export function createNotificationJobInTransaction(
  tx: Transaction,
  jobId: string,
  job: WithFieldValue<NotificationJobDocument>,
): void {
  tx.create(notificationJobRef(jobId), job);
}
