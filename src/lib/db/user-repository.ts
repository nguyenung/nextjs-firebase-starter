import "server-only";

import { FieldValue, type WithFieldValue } from "firebase-admin/firestore";

import { getAdminDb } from "@/lib/firebase/admin";
import { USER_ROLE, type UserDocument } from "@/lib/db/types";

const USERS_COLLECTION = "users";

// gRPC status returned by `DocumentReference.create()` when the document exists
const ALREADY_EXISTS = 6;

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
    await getAdminDb().collection(USERS_COLLECTION).doc(user.uid).create(data);
    return true;
  } catch (error) {
    if (isAlreadyExists(error)) return false;
    throw error;
  }
}

function isAlreadyExists(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === ALREADY_EXISTS;
}
