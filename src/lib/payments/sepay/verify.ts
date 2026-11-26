import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/** Requests signed further than this from our clock are rejected, which limits replays. */
export const SIGNATURE_TOLERANCE_SECONDS = 5 * 60;

export type SignatureCheck = {
  /** Request body exactly as received; re-serialized JSON would not match the signature. */
  rawBody: string;
  /** `X-SePay-Signature` header: `sha256=<hex>`. */
  signature: string | null;
  /** `X-SePay-Timestamp` header: Unix time in seconds. */
  timestamp: string | null;
  secret: string;
  /** Current time in ms; tests pass a fixed value. */
  now?: number;
};

export type SignatureResult = { valid: true } | { valid: false; reason: "missing_headers" | "expired" | "invalid_signature" };

/**
 * Verifies a SePay webhook signed with HMAC-SHA256 (webhook auth set to "HMAC-SHA256" in SePay):
 * `X-SePay-Signature = "sha256=" + hex(HMAC_SHA256(secret, "<timestamp>.<raw body>"))`.
 * See https://developer.sepay.vn/en/sepay-webhooks/xac-thuc
 */
export function verifySepaySignature({ rawBody, signature, timestamp, secret, now = Date.now() }: SignatureCheck): SignatureResult {
  if (!signature || !timestamp || !/^\d+$/.test(timestamp)) {
    return { valid: false, reason: "missing_headers" };
  }

  if (Math.abs(Math.floor(now / 1000) - Number(timestamp)) > SIGNATURE_TOLERANCE_SECONDS) {
    return { valid: false, reason: "expired" };
  }

  const expected = `sha256=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")}`;
  const received = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  // timingSafeEqual needs equal lengths; the expected length is public, so checking it first leaks nothing
  if (received.length !== expectedBytes.length || !timingSafeEqual(received, expectedBytes)) {
    return { valid: false, reason: "invalid_signature" };
  }
  return { valid: true };
}
