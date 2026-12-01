import "server-only";

import type { Transaction, WithFieldValue } from "firebase-admin/firestore";

import type { AdminNotificationDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const ADMIN_NOTIFICATIONS_COLLECTION = "adminNotifications";

/** Creates `adminNotifications/{id}`; the transaction fails if it already exists. */
export function createAdminNotificationInTransaction(
  tx: Transaction,
  id: string,
  notification: WithFieldValue<AdminNotificationDocument>,
): void {
  tx.create(getAdminDb().collection(ADMIN_NOTIFICATIONS_COLLECTION).doc(id), notification);
}
