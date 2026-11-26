import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import { verifySepaySignature } from "@/lib/payments/sepay/verify";

const SECRET = "test-secret";
const NOW_SECONDS = 1_700_000_000;
const NOW = NOW_SECONDS * 1000;
const BODY = JSON.stringify({ id: 92704, transferType: "in", transferAmount: 500000 });

function sign(timestamp: number | string, body = BODY, secret = SECRET) {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

function verify(overrides: Partial<Parameters<typeof verifySepaySignature>[0]> = {}) {
  return verifySepaySignature({
    rawBody: BODY,
    signature: sign(NOW_SECONDS),
    timestamp: String(NOW_SECONDS),
    secret: SECRET,
    now: NOW,
    ...overrides,
  });
}

describe("verifySepaySignature", () => {
  it("accepts a correctly signed, fresh request", () => {
    expect(verify()).toEqual({ valid: true });
  });

  it("matches the format of SePay's documented example", () => {
    // sha256= followed by 64 lowercase hex characters
    expect(sign(NOW_SECONDS)).toMatch(/^sha256=[0-9a-f]{64}$/);
  });

  it.each([NOW_SECONDS - 300, NOW_SECONDS + 300])("accepts a timestamp at the 5-minute boundary (%i)", (timestamp) => {
    expect(verify({ timestamp: String(timestamp), signature: sign(timestamp) })).toEqual({ valid: true });
  });

  it.each([
    ["older than 5 minutes (replay)", NOW_SECONDS - 301],
    ["more than 5 minutes in the future", NOW_SECONDS + 301],
  ])("rejects a timestamp %s", (_, timestamp) => {
    expect(verify({ timestamp: String(timestamp), signature: sign(timestamp) })).toEqual({
      valid: false,
      reason: "expired",
    });
  });

  it.each([
    ["no signature", { signature: null }],
    ["an empty signature", { signature: "" }],
    ["no timestamp", { timestamp: null }],
    ["a non-numeric timestamp", { timestamp: "1700000000abc" }],
    ["a fractional timestamp", { timestamp: "1700000000.5" }],
  ])("rejects a request with %s", (_, overrides) => {
    expect(verify(overrides)).toEqual({ valid: false, reason: "missing_headers" });
  });

  it.each([
    ["signed with another secret", sign(NOW_SECONDS, BODY, "wrong-secret")],
    ["signed over a tampered body", sign(NOW_SECONDS, BODY.replace("500000", "1"))],
    ["signed with another timestamp", sign(NOW_SECONDS - 1)],
    ["missing the sha256= prefix", sign(NOW_SECONDS).replace("sha256=", "")],
    ["in uppercase hex", sign(NOW_SECONDS).toUpperCase()],
    ["of a different length", `${sign(NOW_SECONDS)}00`],
  ])("rejects a signature %s", (_, signature) => {
    expect(verify({ signature })).toEqual({ valid: false, reason: "invalid_signature" });
  });

  it("checks the raw body byte for byte, so re-serialized JSON fails", () => {
    const reformatted = JSON.stringify(JSON.parse(BODY), null, 2);

    expect(verify({ rawBody: reformatted })).toEqual({ valid: false, reason: "invalid_signature" });
  });
});
