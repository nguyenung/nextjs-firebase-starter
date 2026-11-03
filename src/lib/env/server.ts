import "server-only";

import { z } from "zod";

import { parseEnv } from "@/lib/env/parse";

const serverEnvSchema = z.object({
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: z.email(),
  // .env files and platform secrets store the PEM key with escaped newlines
  FIREBASE_PRIVATE_KEY: z
    .string()
    .min(1)
    .transform((key) => key.replace(/\\n/g, "\n")),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  return parseEnv(serverEnvSchema, source, "server");
}

let serverEnv: ServerEnv | undefined;

/**
 * Validated server env. Parsed on first use rather than at import, so `next build`
 * succeeds for pages that never touch these secrets.
 */
export function getServerEnv(): ServerEnv {
  serverEnv ??= parseServerEnv(process.env);
  return serverEnv;
}
