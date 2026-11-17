import { Resend } from "resend";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createResendEmailProvider } from "@/lib/notifications/email/resend";

const send = vi.fn();

vi.mock("resend", () => ({
  Resend: vi.fn(function () {
    return { emails: { send } };
  }),
}));

const message = {
  to: "a@example.com",
  subject: "Subject",
  html: "<p>Hi</p>",
  text: "Hi",
  idempotencyKey: "payment_received_DH1",
};

function createProvider() {
  return createResendEmailProvider({ apiKey: "re_test", from: "Starter <noreply@example.com>" });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createResendEmailProvider", () => {
  it("sends with the configured sender and the job's idempotency key", async () => {
    send.mockResolvedValue({ data: { id: "email-1" }, error: null });

    await expect(createProvider().send(message)).resolves.toEqual({ success: true, providerMessageId: "email-1" });

    expect(Resend).toHaveBeenCalledWith("re_test");
    expect(send).toHaveBeenCalledWith(
      { from: "Starter <noreply@example.com>", to: "a@example.com", subject: "Subject", html: "<p>Hi</p>", text: "Hi" },
      { idempotencyKey: "payment_received_DH1" },
    );
  });

  it.each(["rate_limit_exceeded", "daily_quota_exceeded", "internal_server_error"])(
    "marks %s as retryable",
    async (name) => {
      send.mockResolvedValue({ data: null, error: { name, message: "try later", statusCode: 429 } });

      await expect(createProvider().send(message)).resolves.toEqual({
        success: false,
        error: `${name}: try later`,
        retryable: true,
      });
    },
  );

  it.each(["validation_error", "invalid_from_address", "invalid_api_key"])(
    "marks %s as not retryable",
    async (name) => {
      send.mockResolvedValue({ data: null, error: { name, message: "bad request", statusCode: 422 } });

      await expect(createProvider().send(message)).resolves.toMatchObject({ success: false, retryable: false });
    },
  );

  it("turns a thrown network error into a retryable failure", async () => {
    send.mockRejectedValue(new Error("fetch failed"));

    await expect(createProvider().send(message)).resolves.toEqual({
      success: false,
      error: "fetch failed",
      retryable: true,
    });
  });
});
