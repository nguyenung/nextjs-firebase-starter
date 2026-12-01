import "server-only";

import { Timestamp } from "firebase-admin/firestore";

import {
  claimDueNotificationJobs,
  markNotificationJobDryRun,
  markNotificationJobFailed,
  markNotificationJobSent,
  scheduleNotificationJobRetry,
  type ClaimedNotificationJob,
} from "@/lib/db/notification-job-repository";
import { NOTIFICATION_CHANNEL, type NotificationChannel } from "@/lib/db/types";
import type { ServerEnv } from "@/lib/env/server";
import type { EmailProvider } from "@/lib/notifications/email/provider";
import { createResendEmailProvider } from "@/lib/notifications/email/resend";
import { renderEmail } from "@/lib/notifications/email/templates";
import type { MessageProvider } from "@/lib/notifications/message/provider";
import { createTelegramMessageProvider } from "@/lib/notifications/message/telegram";
import { renderMessage } from "@/lib/notifications/message/templates";
import type { DeliveryResult } from "@/lib/notifications/types";

/** Jobs handled per run; the cron runs every few minutes, so a small batch keeps each run short. */
const BATCH_SIZE = 10;
/** How long a claimed job stays reserved; after that a crashed run's job can be claimed again. */
const LEASE_MS = 2 * 60 * 1000;
const MAX_ATTEMPTS = 5;
/** Wait before attempt 2, 3, 4, 5. */
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];
const MAX_ERROR_LENGTH = 500;

/** A null provider puts its channel in dry-run mode: jobs are rendered but not sent. */
export type NotificationProviders = {
  email: EmailProvider | null;
  message: MessageProvider | null;
};

export type ProcessSummary = {
  claimed: number;
  sent: number;
  dryRun: number;
  retried: number;
  failed: number;
  /** Jobs whose status could not be saved; they are claimed again when the lease expires. */
  errors: number;
};

type Outcome = Exclude<keyof ProcessSummary, "claimed">;

/** Per channel, whether this environment only renders jobs (dry-run) instead of sending them. */
export type DryRunChannels = Record<NotificationChannel, boolean>;

/** A channel sends for real only when its delivery is enabled in env and its credentials are set. */
export function getDryRunChannels(env: ServerEnv): DryRunChannels {
  return {
    [NOTIFICATION_CHANNEL.EMAIL]: !(env.EMAIL_DELIVERY_ENABLED && env.RESEND_API_KEY && env.EMAIL_FROM),
    [NOTIFICATION_CHANNEL.MESSAGE]: !(env.TELEGRAM_DELIVERY_ENABLED && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
  };
}

/** Builds providers from env: a channel gets a provider only when it is not in dry-run mode. */
export function createNotificationProviders(env: ServerEnv): NotificationProviders {
  const dryRun = getDryRunChannels(env);
  return {
    email:
      !dryRun.email && env.RESEND_API_KEY && env.EMAIL_FROM
        ? createResendEmailProvider({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM })
        : null,
    message:
      !dryRun.message && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID
        ? createTelegramMessageProvider({ botToken: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID })
        : null,
  };
}

/** Claims due jobs and delivers them one by one. Never throws for a single job's failure. */
export async function processNotificationJobs(providers: NotificationProviders): Promise<ProcessSummary> {
  const jobs = await claimDueNotificationJobs(BATCH_SIZE, LEASE_MS);
  const summary: ProcessSummary = { claimed: jobs.length, sent: 0, dryRun: 0, retried: 0, failed: 0, errors: 0 };

  for (const job of jobs) {
    try {
      summary[await processJob(job, providers)] += 1;
    } catch (error) {
      console.error(`[notifications] Could not save the result of job ${job.id}:`, error);
      summary.errors += 1;
    }
  }
  return summary;
}

async function processJob(job: ClaimedNotificationJob, providers: NotificationProviders): Promise<Outcome> {
  // attemptCount was incremented on claim, so this catches jobs whose earlier runs kept crashing
  if (job.attemptCount > MAX_ATTEMPTS) {
    return fail(job, "Gave up: the job's lease expired too many times");
  }

  let delivery: DeliveryResult | "dry_run";
  try {
    delivery = await deliver(job, providers);
  } catch (error) {
    // Unknown template, invalid data or missing recipient: retrying cannot fix these
    return fail(job, error instanceof Error ? error.message : String(error));
  }

  if (delivery === "dry_run") {
    // Ids only: the rendered content holds personal data
    console.info(`[notifications] Dry run: ${job.channel} job ${job.id} (${job.template})`);
    await markNotificationJobDryRun(job.id);
    return "dryRun";
  }
  if (delivery.success) {
    await markNotificationJobSent(job.id);
    return "sent";
  }
  if (!delivery.retryable || job.attemptCount >= MAX_ATTEMPTS) {
    return fail(job, delivery.error);
  }

  const delay = RETRY_DELAYS_MS[Math.min(job.attemptCount, RETRY_DELAYS_MS.length) - 1];
  await scheduleNotificationJobRetry(job.id, truncate(delivery.error), Timestamp.fromMillis(Date.now() + delay));
  return "retried";
}

/** Renders the job (throws when it cannot be rendered) and hands it to its channel's provider. */
async function deliver(job: ClaimedNotificationJob, providers: NotificationProviders): Promise<DeliveryResult | "dry_run"> {
  switch (job.channel) {
    case NOTIFICATION_CHANNEL.EMAIL: {
      if (!job.to) throw new Error("Email job has no recipient");
      const email = renderEmail(job.template, job.data);
      if (!providers.email) return "dry_run";
      // The job id stays the same across retries, so Resend drops a duplicate send
      return providers.email.send({ ...email, to: job.to, idempotencyKey: job.id });
    }
    case NOTIFICATION_CHANNEL.MESSAGE: {
      const text = renderMessage(job.template, job.data);
      if (!providers.message) return "dry_run";
      return providers.message.send({ text });
    }
    default:
      throw new Error(`Unknown channel "${String(job.channel)}"`);
  }
}

async function fail(job: ClaimedNotificationJob, error: string): Promise<Outcome> {
  await markNotificationJobFailed(job.id, truncate(error));
  return "failed";
}

function truncate(error: string): string {
  return error.length > MAX_ERROR_LENGTH ? `${error.slice(0, MAX_ERROR_LENGTH)}…` : error;
}
