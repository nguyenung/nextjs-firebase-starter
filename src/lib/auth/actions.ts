"use server";

import { z } from "zod";

import { clearSessionCookie, getSessionUserId, setSessionCookie, verifyIdToken } from "@/lib/auth/session";
import { USER_ROLE } from "@/lib/db/types";
import { createUserIfMissing, getUserById } from "@/lib/db/user-repository";

// Session lifecycle actions called by AuthProvider. They are the sign-in endpoints themselves,
// so unlike other actions they do not require an existing session.

/**
 * The session's user and whether it is an admin. `isAdmin` only decides which links the client
 * shows; admin pages and actions still check the role on the server with requireAdmin().
 */
export async function getSessionStatus(): Promise<{ userId: string | null; isAdmin: boolean }> {
  const userId = await getSessionUserId();
  if (!userId) return { userId: null, isAdmin: false };

  const user = await getUserById(userId);
  return { userId, isAdmin: user?.role === USER_ROLE.ADMIN };
}

const idTokenSchema = z.string().min(1);

export async function createSession(
  idToken: unknown,
): Promise<{ success: true; userId: string } | { success: false; error: string }> {
  const parsed = idTokenSchema.safeParse(idToken);
  if (!parsed.success) return { success: false, error: "Invalid ID token" };

  try {
    const identity = await verifyIdToken(parsed.data);
    // Create the user document before the cookie, so every session has a `users/{uid}` document
    await createUserIfMissing(identity);
    await setSessionCookie(parsed.data);
    return { success: true, userId: identity.uid };
  } catch (error) {
    console.error("[auth] Failed to create session:", error);
    return { success: false, error: "Could not create session" };
  }
}

export async function endSession(): Promise<void> {
  await clearSessionCookie();
}
