"use server";

import { Timestamp } from "firebase-admin/firestore";

import { requireAdmin } from "@/lib/auth/guards";
import { setNotificationsReadAt } from "@/lib/db/user-repository";

/**
 * Marks every admin notification created so far as read for the current admin. Returns the new
 * marker (epoch ms), so the bell can count from the server's clock rather than the browser's.
 */
export async function markNotificationsRead(): Promise<number> {
  const admin = await requireAdmin();
  const now = Timestamp.now();
  await setNotificationsReadAt(admin.id, now);
  return now.toMillis();
}
