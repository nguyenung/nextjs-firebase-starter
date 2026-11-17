import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTelegramMessageProvider } from "@/lib/notifications/message/telegram";

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function createProvider() {
  return createTelegramMessageProvider({ botToken: "123:abc", chatId: "-100200" });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("createTelegramMessageProvider", () => {
  it("posts the text to the configured chat and returns the message id", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true, result: { message_id: 42 } }));

    await expect(createProvider().send({ text: "Hello" })).resolves.toEqual({
      success: true,
      providerMessageId: "42",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      chat_id: "-100200",
      text: "Hello",
      link_preview_options: { is_disabled: true },
    });
  });

  it.each([429, 500, 502])("marks HTTP %i as retryable", async (status) => {
    fetchMock.mockResolvedValue(jsonResponse(status, { ok: false, description: "Too Many Requests" }));

    await expect(createProvider().send({ text: "Hello" })).resolves.toEqual({
      success: false,
      error: "Too Many Requests",
      retryable: true,
    });
  });

  it.each([400, 401, 403])("marks HTTP %i as not retryable", async (status) => {
    fetchMock.mockResolvedValue(jsonResponse(status, { ok: false, description: "Bad Request: chat not found" }));

    await expect(createProvider().send({ text: "Hello" })).resolves.toMatchObject({ success: false, retryable: false });
  });

  it("handles a non-JSON error body", async () => {
    fetchMock.mockResolvedValue(new Response("<html>Bad Gateway</html>", { status: 502 }));

    await expect(createProvider().send({ text: "Hello" })).resolves.toEqual({
      success: false,
      error: "Telegram returned HTTP 502",
      retryable: true,
    });
  });

  it("turns a thrown network error into a retryable failure", async () => {
    fetchMock.mockRejectedValue(new Error("fetch failed"));

    await expect(createProvider().send({ text: "Hello" })).resolves.toEqual({
      success: false,
      error: "fetch failed",
      retryable: true,
    });
  });
});
