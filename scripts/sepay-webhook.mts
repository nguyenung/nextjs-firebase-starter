/**
 * Sends a signed SePay webhook to the local dev server, as SePay would after a bank transfer, so the
 * payment flow can be tested without a real transfer. Local only, checked three ways:
 * - the env must be the local emulator setup (same guard as the seed scripts): no production, Vercel
 *   or CI, a `demo-` project on a local emulator, no service account credentials;
 * - the target URL must be on this machine;
 * - redirects are refused, so a local server cannot forward the signed request elsewhere.
 *
 *   pnpm sepay:webhook --order DH14561178 --amount 171000       # pay an order
 *   pnpm sepay:webhook --order DH14561178 --amount 100000       # underpaid
 *   pnpm sepay:webhook --content "no order code" --amount 50000 # unmatched transfer
 *   pnpm sepay:webhook --order DH14561178 --amount 171000 --id 42   # send twice: the second is a duplicate
 *   pnpm sepay:webhook --order DH14561178 --amount 171000 --stale   # expect 401 (old timestamp)
 *
 * Options:
 *   --order <code>    order code written in the transfer memo
 *   --amount <vnd>    transfer amount (required)
 *   --content <text>  full transfer memo instead of "<order> chuyen tien"
 *   --code <code>     payment code SePay extracted from the memo (sent as `code`); unset by default
 *   --type in|out     transfer direction (default in)
 *   --id <number>     SePay transaction id (default: a new one each run; reuse it to test dedup)
 *   --url <origin>    dev server origin (default http://localhost:3000)
 *   --stale           sign with a timestamp 10 minutes old (rejected by the server)
 *   --bad-signature   sign with a wrong secret (rejected by the server)
 *
 * Reads .env.local (via `--env-file`) and never prints SEPAY_WEBHOOK_SECRET. Plain Node TypeScript
 * like the other scripts: no `@/` aliases or app env helpers.
 */
import { createHmac } from "node:crypto";
import { parseArgs } from "node:util";

import { assertLocalEnv, fail } from "./lib/local-env.mts";

// Before anything else: a real project's env means a real webhook secret
assertLocalEnv();

const WEBHOOK_PATH = "/api/webhooks/sepay";
const LOCAL_HOSTNAMES = ["localhost", "127.0.0.1", "[::1]"];
const STALE_SECONDS = 10 * 60;

const { values } = parseArgs({
  options: {
    order: { type: "string" },
    amount: { type: "string" },
    content: { type: "string" },
    code: { type: "string" },
    type: { type: "string", default: "in" },
    id: { type: "string" },
    url: { type: "string", default: "http://localhost:3000" },
    stale: { type: "boolean", default: false },
    "bad-signature": { type: "boolean", default: false },
  },
});

const secret = process.env.SEPAY_WEBHOOK_SECRET;
if (!secret) fail("SEPAY_WEBHOOK_SECRET is not set in .env.local.");

let target: URL;
try {
  target = new URL(WEBHOOK_PATH, values.url);
} catch {
  fail(`--url is not a valid URL: "${values.url}".`);
}
if (target.protocol !== "http:" && target.protocol !== "https:") fail("--url must use http or https.");
if (!LOCAL_HOSTNAMES.includes(target.hostname)) {
  fail(`Refusing to send to "${target.hostname}": this script only targets a dev server on this machine.`);
}

if (!values.order && values.content === undefined) fail("Pass --order <code> or --content <text>.");
const amount = Number(values.amount);
if (!Number.isInteger(amount) || amount <= 0) fail("--amount must be a positive integer (VND).");
if (values.type !== "in" && values.type !== "out") fail('--type must be "in" or "out".');

// SePay ids are positive integers; a millisecond timestamp is unique enough for manual runs
const id = values.id ?? String(Date.now());
if (!/^[1-9]\d*$/.test(id)) fail("--id must be a positive integer.");

const now = new Date();
const body = JSON.stringify({
  id: Number(id),
  gateway: "TestBank",
  transactionDate: toVietnamDateTime(now),
  accountNumber: process.env.SEPAY_BANK_ACCOUNT_NUMBER ?? null,
  code: values.code ?? null,
  content: values.content ?? `${values.order} chuyen tien`,
  transferType: values.type,
  transferAmount: amount,
  accumulated: 0,
  subAccount: null,
  referenceCode: `TEST${id}`,
  description: "",
});

// Same scheme as src/lib/payments/sepay/verify.ts: "sha256=" + hex(HMAC_SHA256(secret, "<ts>.<body>"))
const timestamp = String(Math.floor(now.getTime() / 1000) - (values.stale ? STALE_SECONDS : 0));
const signingSecret = values["bad-signature"] ? `${secret}-wrong` : secret;
const signature = `sha256=${createHmac("sha256", signingSecret).update(`${timestamp}.${body}`).digest("hex")}`;

console.log(`POST ${target.href}`);
console.log(body);

let response: Response;
try {
  response = await fetch(target, {
    method: "POST",
    headers: { "content-type": "application/json", "x-sepay-timestamp": timestamp, "x-sepay-signature": signature },
    body,
    // A redirect would re-send the signed body to wherever it points
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
} catch (error) {
  // fetch reports the reason (connection refused, redirect) in `cause`
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : String(error);
  fail(`Request failed (is the dev server running?): ${cause}`);
}

console.log(`\n${response.status} ${response.statusText}`);
console.log(await response.text());
if (response.ok) console.log("\nThe dev server log shows how it was handled: [webhooks/sepay] Processed ...");

/** `YYYY-MM-DD HH:mm:ss` in Vietnam time (UTC+7, no daylight saving), as SePay sends it. */
function toVietnamDateTime(date: Date): string {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 19).replace("T", " ");
}
