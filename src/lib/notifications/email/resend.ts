import "server-only";

import { Resend } from "resend";

import type { EmailMessage, EmailProvider } from "@/lib/notifications/email/provider";
import type { DeliveryResult } from "@/lib/notifications/types";

// Resend error names worth retrying; anything else (invalid address, bad key...) will fail again
const RETRYABLE_ERRORS = new Set([
  "application_error",
  "internal_server_error",
  "rate_limit_exceeded",
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
  "concurrent_idempotent_requests",
]);

type ResendConfig = {
  apiKey: string;
  /** Sender, e.g. `Firebase Starter <noreply@example.com>`; the domain must be verified in Resend. */
  from: string;
};

export function createResendEmailProvider(config: ResendConfig): EmailProvider {
  const resend = new Resend(config.apiKey);

  return {
    async send(message: EmailMessage): Promise<DeliveryResult> {
      try {
        const { data, error } = await resend.emails.send(
          {
            from: config.from,
            to: message.to,
            subject: message.subject,
            html: message.html,
            text: message.text,
          },
          { idempotencyKey: message.idempotencyKey },
        );

        if (error) {
          return { success: false, error: `${error.name}: ${error.message}`, retryable: RETRYABLE_ERRORS.has(error.name) };
        }
        return { success: true, providerMessageId: data.id };
      } catch (error) {
        // Network failures and other unexpected errors: retry rather than drop the email
        return { success: false, error: error instanceof Error ? error.message : String(error), retryable: true };
      }
    },
  };
}
