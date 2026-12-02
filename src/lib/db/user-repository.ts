import "server-only";

import { FieldValue, Timestamp, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { isAlreadyExistsError } from "@/lib/db/firestore-errors";
import { fetchPageByCreatedAt, type Page } from "@/lib/db/pagination";
import { USER_ROLE, type UserDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const USERS_COLLECTION = "users";

type NewUser = {
  uid: string;
  email: string | null;
  name: string | null;
};

/**
 * Creates `users/{uid}` with the default role. An existing document is left untouched, so a
 * role granted later is never reset on sign-in. Returns whether a document was created.
 */
export async function createUserIfMissing(user: NewUser): Promise<boolean> {
  const data: WithFieldValue<UserDocument> = {
    email: user.email,
    name: user.name,
    role: USER_ROLE.USER,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  try {
    await userRef(user.uid).create(data);
    return true;
  } catch (error) {
    if (isAlreadyExistsError(error)) return false;
    throw error;
  }
}

function userRef(uid: string) {
  return getAdminDb().collection(USERS_COLLECTION).doc(uid);
}

export async function getUserById(uid: string): Promise<UserDocument | null> {
  const snapshot = await userRef(uid).get();
  if (!snapshot.exists) return null;

  // Only the server writes `users` (see createUserIfMissing), so the stored shape is trusted
  return snapshot.data() as UserDocument;
}

/** Moves the user's admin-notification read marker; everything created before `at` counts as read. */
export async function setNotificationsReadAt(uid: string, at: Timestamp): Promise<void> {
  await userRef(uid).update({ notificationsReadAt: at, updatedAt: FieldValue.serverTimestamp() });
}

/**
 * The id of the user with this email, or null. Emails come from Firebase Auth; the lookup is exact
 * apart from case and surrounding spaces, which admins type loosely.
 */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const users = getAdminDb().collection(USERS_COLLECTION);
  // Auth usually stores emails lowercase; also try the address exactly as typed
  for (const candidate of new Set([normalized, email.trim()])) {
    const snapshot = await users.where("email", "==", candidate).limit(1).get();
    if (!snapshot.empty) return snapshot.docs[0].id;
  }
  return null;
}

/** Users by id in one round trip; ids without a document are left out of the map. */
export async function getUsersByIds(uids: string[]): Promise<Map<string, UserDocument>> {
  const unique = [...new Set(uids)];
  if (unique.length === 0) return new Map();

  const snapshots = await getAdminDb().getAll(...unique.map(userRef));
  // Only the server writes `users` (see createUserIfMissing), so the stored shape is trusted
  return new Map(snapshots.filter((doc) => doc.exists).map((doc) => [doc.id, doc.data() as UserDocument]));
}

export async function getUserByIdInTransaction(tx: Transaction, uid: string): Promise<UserDocument | null> {
  const snapshot = await tx.get(userRef(uid));
  // Only the server writes `users` (see createUserIfMissing), so the stored shape is trusted
  return snapshot.exists ? (snapshot.data() as UserDocument) : null;
}

/** Number of users, optionally only those who signed up since a moment. */
export async function countUsers(since: Date | null): Promise<number> {
  const users = getAdminDb().collection(USERS_COLLECTION);
  const query = since ? users.where("createdAt", ">=", Timestamp.fromDate(since)) : users;
  return (await query.count().get()).data().count;
}

/** One page of all users, newest first. See fetchPageByCreatedAt; the cursor is a uid. */
export async function listUsers({ limit, after }: { limit: number; after: string | null }): Promise<Page<UserDocument>> {
  const users = getAdminDb().collection(USERS_COLLECTION);
  return fetchPageByCreatedAt<UserDocument>(users, users, { limit, after });
}
