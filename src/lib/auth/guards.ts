import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { getSessionUserId } from "@/lib/auth/session";
import { SIGN_IN_REDIRECT_PATH } from "@/lib/auth/sign-in-redirect";
import { USER_ROLE, type UserRole } from "@/lib/db/types";
import { getUserById } from "@/lib/db/user-repository";

/** Where requireAdmin sends signed-in users without the admin role; signing in again would not help. */
export const FORBIDDEN_REDIRECT_PATH = "/";

export type CurrentUser = {
  id: string;
  email: string | null;
  name: string | null;
  role: UserRole;
  /** Admin notifications created before this (epoch ms) are read; null if none was ever read. */
  notificationsReadAt: number | null;
};

/**
 * Current signed-in user, or redirects to the sign-in page when there is no valid session or no
 * `users/{uid}` document. Reads the role from Firestore on every request (memoized per request),
 * so a revoked role takes effect immediately.
 *
 * Call it in every page, Server Action, and Route Handler that needs a user: a layout check is
 * only a first gate, because layouts do not re-render on client navigation.
 */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  const userId = await getSessionUserId();
  if (!userId) redirect(SIGN_IN_REDIRECT_PATH);

  const user = await getUserById(userId);
  if (!user) redirect(SIGN_IN_REDIRECT_PATH);

  return {
    id: userId,
    email: user.email,
    name: user.name,
    role: user.role,
    notificationsReadAt: user.notificationsReadAt?.toMillis() ?? null,
  };
});

/** Like requireUser, but also redirects users without the admin role to the home page. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== USER_ROLE.ADMIN) redirect(FORBIDDEN_REDIRECT_PATH);

  return user;
}
