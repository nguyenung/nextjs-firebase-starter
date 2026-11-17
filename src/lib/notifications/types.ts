/**
 * Outcome of handing one notification to a provider. `retryable` tells the processor whether
 * trying again later can succeed (rate limit, outage) or not (invalid address, bad config).
 */
export type DeliveryResult =
  | { success: true; providerMessageId: string | null }
  | { success: false; error: string; retryable: boolean };
