import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import { getAdminAuth } from "@/lib/firebase/admin";

export const SESSION_COOKIE_NAME = "session";

// Firebase accepts 5 minutes to 2 weeks
const SESSION_MAX_AGE_SECONDS = 5 * 24 * 60 * 60;

/**
 * Exchanges a Firebase ID token for an httpOnly session cookie and sets it on the response.
 * Must be called from a Server Action or Route Handler. Throws if the ID token is invalid.
 */
export async function createSessionCookie(idToken: string): Promise<string> {
  const auth = getAdminAuth();
  const { uid } = await auth.verifyIdToken(idToken);
  const sessionCookie = await auth.createSessionCookie(idToken, {
    expiresIn: SESSION_MAX_AGE_SECONDS * 1000,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, sessionCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  return uid;
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/**
 * User id of the current session, or null when the cookie is missing, expired, or invalid.
 * Verifies the signature locally (no revocation check), memoized per request.
 */
export const getSessionUserId = cache(async (): Promise<string | null> => {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) return null;

  try {
    const { uid } = await getAdminAuth().verifySessionCookie(sessionCookie);
    return uid;
  } catch {
    return null;
  }
});
