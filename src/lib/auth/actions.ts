"use server";

import { z } from "zod";

import { clearSessionCookie, createSessionCookie, getSessionUserId } from "@/lib/auth/session";

// Session lifecycle actions called by AuthProvider. They are the sign-in endpoints themselves,
// so unlike other actions they do not require an existing session.

export async function getSessionStatus(): Promise<{ userId: string | null }> {
  return { userId: await getSessionUserId() };
}

const idTokenSchema = z.string().min(1);

export async function createSession(
  idToken: unknown,
): Promise<{ success: true; userId: string } | { success: false; error: string }> {
  const parsed = idTokenSchema.safeParse(idToken);
  if (!parsed.success) return { success: false, error: "Invalid ID token" };

  try {
    const userId = await createSessionCookie(parsed.data);
    return { success: true, userId };
  } catch (error) {
    console.error("[auth] Failed to create session:", error);
    return { success: false, error: "Could not create session" };
  }
}

export async function endSession(): Promise<void> {
  await clearSessionCookie();
}
