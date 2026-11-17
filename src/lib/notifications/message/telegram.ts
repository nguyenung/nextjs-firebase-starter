import "server-only";

import type { ChatMessage, MessageProvider } from "@/lib/notifications/message/provider";
import type { DeliveryResult } from "@/lib/notifications/types";

type TelegramConfig = {
  botToken: string;
  /** Admin chat id: a user, group (negative number) or `@channelusername`. */
  chatId: string;
};

// Subset of the Bot API response: https://core.telegram.org/bots/api#making-requests
type TelegramResponse = {
  ok: boolean;
  description?: string;
  result?: { message_id?: number };
};

// 429 (rate limit) and 5xx can succeed later; other 4xx (bad token, chat not found, bot blocked) cannot
function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export function createTelegramMessageProvider(config: TelegramConfig): MessageProvider {
  return {
    async send(message: ChatMessage): Promise<DeliveryResult> {
      try {
        const response = await fetch(`https://api.telegram.org/bot${config.botToken}/sendMessage`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chat_id: config.chatId,
            text: message.text,
            link_preview_options: { is_disabled: true },
          }),
        });
        // A proxy or outage can answer with a non-JSON body
        const payload = (await response.json().catch(() => null)) as TelegramResponse | null;

        if (!response.ok || !payload?.ok) {
          return {
            success: false,
            error: payload?.description ?? `Telegram returned HTTP ${response.status}`,
            retryable: isRetryableStatus(response.status),
          };
        }
        const messageId = payload.result?.message_id;
        return { success: true, providerMessageId: messageId === undefined ? null : String(messageId) };
      } catch (error) {
        // Network failures: retry rather than drop the message. The URL holds the token, so log only the message.
        return { success: false, error: error instanceof Error ? error.message : String(error), retryable: true };
      }
    },
  };
}
