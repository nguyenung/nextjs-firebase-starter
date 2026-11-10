import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { getSessionUserId } from "@/lib/auth/session";
import { USER_ROLE, type UserRole } from "@/lib/db/types";
import { getUserById } from "@/lib/db/user-repository";

/** Where guards send visitors who may not see the page. Sign-in happens from the header there. */
export const SIGN_IN_REDIRECT_PATH = "/";

export type CurrentUser = {
  id: string;
  email: string | null;
  name: string | null;
  role: UserRole;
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

  return { id: userId, email: user.email, name: user.name, role: user.role };
});

/** Like requireUser, but also redirects users without the admin role. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== USER_ROLE.ADMIN) redirect(SIGN_IN_REDIRECT_PATH);

  return user;
}
