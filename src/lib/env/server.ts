import "server-only";

import { z } from "zod";

import { parseEnv } from "@/lib/env/parse";

const serverEnvSchema = z
  .object({
    FIREBASE_PROJECT_ID: z.string().min(1),
    FIREBASE_CLIENT_EMAIL: z.email().optional(),
    // .env files and platform secrets store the PEM key with escaped newlines
    FIREBASE_PRIVATE_KEY: z
      .string()
      .min(1)
      .transform((key) => key.replace(/\\n/g, "\n"))
      .optional(),
    // Set only for local development; the Admin SDK reads these and talks to the emulators
    FIRESTORE_EMULATOR_HOST: z.string().min(1).optional(),
    FIREBASE_AUTH_EMULATOR_HOST: z.string().min(1).optional(),

    // Bearer token the cron caller sends to /api/cron/*; when unset, cron endpoints reject every call
    CRON_SECRET: z.string().min(32).optional(),

    // HMAC key from the SePay webhook settings (auth "HMAC-SHA256"); when unset, the webhook rejects every call
    SEPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
    // Account that receives payments, shown on the payment page and encoded in the SePay QR.
    // SEPAY_BANK_CODE is the bank's name as SePay's QR service knows it, e.g. `MBBank`, `Vietcombank`.
    // When any is unset, the payment page shows the order without a QR.
    SEPAY_BANK_CODE: z.string().min(1).optional(),
    SEPAY_BANK_ACCOUNT_NUMBER: z.string().min(1).optional(),
    SEPAY_BANK_ACCOUNT_NAME: z.string().min(1).optional(),

    // Notification delivery: each channel runs in dry-run mode unless explicitly enabled
    EMAIL_DELIVERY_ENABLED: z.stringbool().default(false),
    RESEND_API_KEY: z.string().min(1).optional(),
    /** Sender, e.g. `Firebase Starter <noreply@example.com>`; the domain must be verified in Resend. */
    EMAIL_FROM: z.string().min(1).optional(),
    TELEGRAM_DELIVERY_ENABLED: z.stringbool().default(false),
    TELEGRAM_BOT_TOKEN: z.string().min(1).optional(),
    TELEGRAM_CHAT_ID: z.string().min(1).optional(),

    // Media storage: any S3-compatible bucket (Cloudflare R2 by default). Set all of them or none;
    // when unset, image uploads are turned off and the rest of the app runs as usual.
    STORAGE_ENDPOINT: z.url().optional(),
    /** `auto` for R2 (the default when unset). */
    STORAGE_REGION: z.string().min(1).optional(),
    STORAGE_BUCKET: z.string().min(1).optional(),
    STORAGE_ACCESS_KEY_ID: z.string().min(1).optional(),
    STORAGE_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    /** Public base URL objects are served from, e.g. `https://media.example.com`; no trailing slash. */
    STORAGE_PUBLIC_BASE_URL: z
      .url()
      .transform((url) => url.replace(/\/+$/, ""))
      .optional(),
  })
  .superRefine((env, ctx) => {
    const requireKeys = (keys: readonly (keyof typeof env)[]) => {
      for (const key of keys) {
        if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: "Required" });
      }
    };

    // Real Firebase needs service account credentials
    if (!env.FIRESTORE_EMULATOR_HOST) requireKeys(["FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY"]);
    if (env.EMAIL_DELIVERY_ENABLED) requireKeys(["RESEND_API_KEY", "EMAIL_FROM"]);
    if (env.TELEGRAM_DELIVERY_ENABLED) requireKeys(["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"]);

    // Storage is all or nothing: a half-configured bucket would fail at upload time instead of here
    const storageKeys = [
      "STORAGE_ENDPOINT",
      "STORAGE_BUCKET",
      "STORAGE_ACCESS_KEY_ID",
      "STORAGE_SECRET_ACCESS_KEY",
      "STORAGE_PUBLIC_BASE_URL",
    ] as const;
    if (storageKeys.some((key) => env[key])) requireKeys(storageKeys);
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
