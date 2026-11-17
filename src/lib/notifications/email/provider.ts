import type { DeliveryResult } from "@/lib/notifications/types";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Lets the provider drop a duplicate send of the same job, e.g. the job id. */
  idempotencyKey: string;
};

/** Contract for email adapters (Resend today). Adapters never throw: failures are results. */
export interface EmailProvider {
  send(message: EmailMessage): Promise<DeliveryResult>;
}
