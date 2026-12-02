/**
 * Queues sample notification jobs in the local Firestore emulator, so the cron endpoint has
 * something to deliver. Emulator only: it refuses to run against a real project.
 *
 *   pnpm seed:notifications --email you@example.com      # one email job + one Telegram job
 *   pnpm seed:notifications --channel message            # Telegram job only, no email needed
 *
 * Options: --email <to>, --channel email|message|all (default all), --order <code>, --amount <vnd>.
 * Runs on Node's built-in TypeScript support, so it uses relative imports and plain `process.env`
 * (loaded from .env.local by `--env-file`) instead of the app's `@/` aliases and env helpers.
 */
import { parseArgs } from "node:util";

import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore, type WithFieldValue } from "firebase-admin/firestore";

import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_JOB_STATUS,
  NOTIFICATION_TEMPLATE,
  ORDER_STATUS,
  type NotificationChannel,
  type NotificationJobDocument,
} from "../src/lib/db/types.ts";
import { assertLocalEnv, fail } from "./lib/local-env.mts";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    channel: { type: "string", default: "all" },
    order: { type: "string", default: `SEED-${Date.now()}` },
    amount: { type: "string", default: "199000" },
  },
});

const { projectId, emulatorHost } = assertLocalEnv();

const channels: NotificationChannel[] =
  values.channel === "all"
    ? [NOTIFICATION_CHANNEL.EMAIL, NOTIFICATION_CHANNEL.MESSAGE]
    : [values.channel as NotificationChannel];
if (!channels.every((channel) => Object.values(NOTIFICATION_CHANNEL).includes(channel))) {
  fail(`--channel must be email, message or all (got "${values.channel}").`);
}
if (channels.includes(NOTIFICATION_CHANNEL.EMAIL) && !values.email) {
  fail("--email is required for the email job (or pass --channel message).");
}
const amount = Number(values.amount);
if (!Number.isInteger(amount) || amount < 0) fail("--amount must be a non-negative integer.");

// Same shape as `enqueueNotification` (src/lib/notifications/outbox.ts), written outside a transaction
function newJob(
  channel: NotificationChannel,
  fields: Pick<NotificationJobDocument, "template" | "to" | "data">,
): WithFieldValue<NotificationJobDocument> {
  return {
    channel,
    ...fields,
    status: NOTIFICATION_JOB_STATUS.QUEUED,
    attemptCount: 0,
    nextAttemptAt: FieldValue.serverTimestamp(),
    lastError: null,
    sentAt: null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
}

const jobs: Record<string, WithFieldValue<NotificationJobDocument>> = {};
if (channels.includes(NOTIFICATION_CHANNEL.EMAIL)) {
  jobs[`${NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED}_${values.order}`] = newJob(NOTIFICATION_CHANNEL.EMAIL, {
    template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
    to: values.email!,
    data: { orderCode: values.order, amount, name: "Test User" },
  });
}
if (channels.includes(NOTIFICATION_CHANNEL.MESSAGE)) {
  jobs[`${NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED}_${values.order}`] = newJob(NOTIFICATION_CHANNEL.MESSAGE, {
    template: NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED,
    to: null,
    data: { orderCode: values.order, amount, status: ORDER_STATUS.PAID, customer: values.email ?? "test@example.com" },
  });
}

const db = getFirestore(initializeApp({ projectId }));
for (const [id, job] of Object.entries(jobs)) {
  // create() fails if the id exists, like the outbox; pass another --order to queue new jobs
  await db.collection("notificationJobs").doc(id).create(job);
  console.log(`Queued notificationJobs/${id}`);
}
console.log(`Done (${projectId} on ${emulatorHost}). Now call /api/cron/notifications.`);
