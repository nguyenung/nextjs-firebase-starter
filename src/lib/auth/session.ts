import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";

import { getAdminAuth } from "@/lib/firebase/admin";
import { UI_PREFERENCE_COOKIES } from "@/lib/ui-preferences";

export const SESSION_COOKIE_NAME = "session";

// Firebase accepts 5 minutes to 2 weeks
const SESSION_MAX_AGE_SECONDS = 5 * 24 * 60 * 60;

export type VerifiedIdToken = {
  uid: string;
  email: string | null;
  name: string | null;
};

/** Verifies a Firebase ID token and returns its identity claims. Throws if the token is invalid. */
export async function verifyIdToken(idToken: string): Promise<VerifiedIdToken> {
  const decoded = await getAdminAuth().verifyIdToken(idToken);
  // `name` is a provider claim, typed loosely on DecodedIdToken
  const name: unknown = decoded.name;

  return {
    uid: decoded.uid,
    email: decoded.email ?? null,
    name: typeof name === "string" ? name : null,
  };
}

/**
 * Exchanges a verified Firebase ID token for an httpOnly session cookie and sets it on the
 * response. Must be called from a Server Action or Route Handler.
 */
export async function setSessionCookie(idToken: string): Promise<void> {
  const sessionCookie = await getAdminAuth().createSessionCookie(idToken, {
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
}

/** Deletes the session cookie and the signed-in person's UI preferences, which go with the session. */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  for (const name of UI_PREFERENCE_COOKIES) cookieStore.delete(name);
}

/**
 * User id of the current session, or null when the cookie is missing, expired, or invalid.
 * Verifies the signature locally (no revocation check), memoized per request.
 */
export const getSessionUserId = cache(async (): Promise<string | null> => {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) return null;

  // Verifying checks expiry against the current time, which Cache Components forbids while
  // prerendering (even with cookies available); this makes it wait for a real request
  await connection();
  try {
    const { uid } = await getAdminAuth().verifySessionCookie(sessionCookie);
    return uid;
  } catch {
    return null;
  }
});
