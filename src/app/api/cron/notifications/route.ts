import { createHash, timingSafeEqual } from "node:crypto";

import { getServerEnv } from "@/lib/env/server";
import { createNotificationProviders, processNotificationJobs } from "@/lib/notifications/processor";

/** Delivers due notification jobs. Called on a schedule by the Cloudflare Worker with `CRON_SECRET`. */
export async function GET(request: Request) {
  const env = getServerEnv();
  if (!isAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await processNotificationJobs(createNotificationProviders(env));
    return Response.json(summary);
  } catch (error) {
    console.error("[cron/notifications] Run failed:", error);
    return Response.json({ error: "Processing failed" }, { status: 500 });
  }
}

function isAuthorized(header: string | null, secret: string | undefined): boolean {
  // No secret configured: reject everything rather than run unauthenticated
  if (!secret || !header) return false;
  // Hash both sides so timingSafeEqual gets equal lengths and leaks nothing about the secret
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}
