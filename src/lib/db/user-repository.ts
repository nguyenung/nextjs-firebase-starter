import "server-only";

import { FieldValue, Timestamp, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { isAlreadyExistsError } from "@/lib/db/firestore-errors";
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
