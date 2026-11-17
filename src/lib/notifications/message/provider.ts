import type { DeliveryResult } from "@/lib/notifications/types";

export type ChatMessage = {
  /** Plain text; adapters send it without markup parsing, so no escaping is needed. */
  text: string;
};

/**
 * Contract for chat adapters (Telegram today). Messages go to the admin chat set in the adapter's
 * config, matching jobs on the message channel whose `to` is null. Adapters never throw.
 */
export interface MessageProvider {
  send(message: ChatMessage): Promise<DeliveryResult>;
}
