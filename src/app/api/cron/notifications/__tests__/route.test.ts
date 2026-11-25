import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/cron/notifications/route";
import { getServerEnv, type ServerEnv } from "@/lib/env/server";
import { processNotificationJobs } from "@/lib/notifications/processor";

vi.mock("@/lib/env/server", () => ({ getServerEnv: vi.fn() }));
vi.mock("@/lib/notifications/processor", () => ({
  createNotificationProviders: vi.fn(() => ({ email: null, message: null })),
  processNotificationJobs: vi.fn(),
}));

const SECRET = "s".repeat(32);

function setSecret(secret: string | undefined) {
  vi.mocked(getServerEnv).mockReturnValue({ CRON_SECRET: secret } as ServerEnv);
}

function call(authorization?: string) {
  const headers = authorization ? { authorization } : undefined;
  return GET(new Request("http://localhost/api/cron/notifications", { headers }));
}

beforeEach(() => {
  vi.clearAllMocks();
  setSecret(SECRET);
});

describe("GET /api/cron/notifications", () => {
  it("runs the processor and returns its summary", async () => {
    const summary = { claimed: 1, sent: 1, dryRun: 0, retried: 0, failed: 0, errors: 0 };
    vi.mocked(processNotificationJobs).mockResolvedValue(summary);

    const response = await call(`Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(summary);
  });

  it.each([
    ["no header", undefined],
    ["a wrong secret", `Bearer ${"x".repeat(32)}`],
    ["the secret without Bearer", SECRET],
  ])("rejects %s", async (_, authorization) => {
    const response = await call(authorization);

    expect(response.status).toBe(401);
    expect(processNotificationJobs).not.toHaveBeenCalled();
  });

  it("rejects every call when CRON_SECRET is not configured", async () => {
    setSecret(undefined);

    const response = await call("Bearer undefined");

    expect(response.status).toBe(401);
    expect(processNotificationJobs).not.toHaveBeenCalled();
  });

  it("returns 500 without details when the run fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(processNotificationJobs).mockRejectedValue(new Error("Firestore unavailable"));

    const response = await call(`Bearer ${SECRET}`);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "Processing failed" });
  });
});
