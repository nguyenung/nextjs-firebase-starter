import type { Timestamp } from "firebase-admin/firestore";

export const USER_ROLE = {
  USER: "user",
  ADMIN: "admin",
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

/** `users/{uid}`: written only by the server; the document id is the Firebase Auth uid. */
export type UserDocument = {
  email: string | null;
  name: string | null;
  role: UserRole;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};
