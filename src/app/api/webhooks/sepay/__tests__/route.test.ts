import { createHmac } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/webhooks/sepay/route";
import { getServerEnv, type ServerEnv } from "@/lib/env/server";
import { processSepayTransaction } from "@/lib/payments/sepay/processor";

vi.mock("@/lib/env/server", () => ({ getServerEnv: vi.fn() }));
vi.mock("@/lib/payments/sepay/processor", () => ({ processSepayTransaction: vi.fn() }));

const SECRET = "sepay-test-secret";
const BODY = JSON.stringify({
  id: 92704,
  transferType: "in",
  transferAmount: 199000,
  content: "DH00000042 chuyen tien",
});

function sign(body: string, timestamp: string, secret = SECRET) {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

function call({
  body = BODY,
  timestamp = String(Math.floor(Date.now() / 1000)),
  signature,
}: { body?: string; timestamp?: string | null; signature?: string | null } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (timestamp !== null) headers["x-sepay-timestamp"] = timestamp;
  const signatureHeader = signature === undefined ? sign(body, timestamp ?? "") : signature;
  if (signatureHeader !== null) headers["x-sepay-signature"] = signatureHeader;

  return POST(new Request("http://localhost/api/webhooks/sepay", { method: "POST", headers, body }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getServerEnv).mockReturnValue({ SEPAY_WEBHOOK_SECRET: SECRET } as ServerEnv);
  vi.mocked(processSepayTransaction).mockResolvedValue({ outcome: "matched", orderCode: "DH00000042", status: "paid" });
});

describe("POST /api/webhooks/sepay", () => {
  it("processes a signed transfer and answers exactly {success: true}", async () => {
    const response = await call();

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('{"success":true}');
    expect(processSepayTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ id: "92704", transferType: "in", amount: 199000, content: "DH00000042 chuyen tien" }),
    );
  });

  it.each([
    ["a duplicate", { outcome: "duplicate" }],
    ["an unmatched transfer", { outcome: "unmatched", orderCode: null }],
    ["an outgoing transfer", { outcome: "ignored" }],
  ] as const)("acknowledges %s, so SePay does not retry it", async (_, outcome) => {
    vi.mocked(processSepayTransaction).mockResolvedValue(outcome);

    const response = await call();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
  });

  it.each([
    ["no signature", { signature: null }],
    ["no timestamp", { timestamp: null }],
    ["a signature made with another secret", { signature: sign(BODY, String(Math.floor(Date.now() / 1000)), "other") }],
    ["an expired timestamp", { timestamp: String(Math.floor(Date.now() / 1000) - 600) }],
  ])("rejects a call with %s", async (_, options) => {
    const response = await call(options);

    expect(response.status).toBe(401);
    expect(processSepayTransaction).not.toHaveBeenCalled();
  });

  it("rejects every call when SEPAY_WEBHOOK_SECRET is not configured", async () => {
    vi.mocked(getServerEnv).mockReturnValue({} as ServerEnv);

    const response = await call();

    expect(response.status).toBe(401);
    expect(processSepayTransaction).not.toHaveBeenCalled();
  });

  it("rejects a signed but invalid payload with 400", async () => {
    const response = await call({ body: JSON.stringify({ id: 1, transferType: "in" }) });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ success: false, error: "Invalid payload" });
    expect(processSepayTransaction).not.toHaveBeenCalled();
  });

  it("answers 500 without details when processing fails", async () => {
    vi.mocked(processSepayTransaction).mockRejectedValue(new Error("Firestore unavailable"));

    const response = await call();

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ success: false, error: "Processing failed" });
  });
});
