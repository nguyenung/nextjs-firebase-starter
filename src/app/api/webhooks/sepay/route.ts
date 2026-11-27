import { getServerEnv } from "@/lib/env/server";
import { parseSepayWebhook } from "@/lib/payments/sepay/parse";
import { processSepayTransaction } from "@/lib/payments/sepay/processor";
import { verifySepaySignature } from "@/lib/payments/sepay/verify";

/**
 * SePay calls this for every bank transaction. SePay treats only HTTP 200/201 with exactly
 * `{"success": true}` as delivered, so every handled transfer answers that, including duplicates,
 * outgoing and unmatched transfers. Failures answer with an error status and no details.
 */
export async function POST(request: Request) {
  const secret = getServerEnv().SEPAY_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[webhooks/sepay] SEPAY_WEBHOOK_SECRET is not set; rejecting the call");
    return failure("Unauthorized", 401);
  }

  // The signature covers the body byte for byte, so read it raw before parsing
  const rawBody = await request.text();
  const signature = verifySepaySignature({
    rawBody,
    signature: request.headers.get("x-sepay-signature"),
    timestamp: request.headers.get("x-sepay-timestamp"),
    secret,
  });
  if (!signature.valid) {
    console.warn("[webhooks/sepay] Rejected call:", signature.reason);
    return failure("Unauthorized", 401);
  }

  const parsed = parseSepayWebhook(rawBody);
  if (!parsed.success) {
    console.error("[webhooks/sepay] Invalid payload:", parsed.error);
    return failure("Invalid payload", 400);
  }

  try {
    const result = await processSepayTransaction(parsed.transaction);
    console.info("[webhooks/sepay] Processed", { sepayId: parsed.transaction.id, ...result });
    return Response.json({ success: true });
  } catch (error) {
    // An error status lets SePay retry, if retries on error status are enabled in its settings
    console.error("[webhooks/sepay] Processing failed:", { sepayId: parsed.transaction.id, error });
    return failure("Processing failed", 500);
  }
}

function failure(error: string, status: number) {
  return Response.json({ success: false, error }, { status });
}
