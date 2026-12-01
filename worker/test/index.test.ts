import { describe, expect, it, vi } from "vitest";

import worker, { CRON_PATHS, runCronJobs, type Env } from "../src/index";

const ENV: Env = { APP_URL: "https://shop.example.com/", CRON_SECRET: "s".repeat(32) };

function fakeFetch(status = 200) {
  return vi.fn<typeof fetch>(async () => new Response("{}", { status }));
}

describe("runCronJobs", () => {
  it("calls every cron endpoint with the secret as a Bearer token", async () => {
    const fetcher = fakeFetch();

    const results = await runCronJobs(ENV, fetcher);

    expect(fetcher).toHaveBeenCalledTimes(CRON_PATHS.length);
    const [url, init] = fetcher.mock.calls[0];
    // The trailing slash in APP_URL is dropped
    expect(url).toBe("https://shop.example.com/api/cron/notifications");
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${ENV.CRON_SECRET}`);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(results).toEqual([{ path: "/api/cron/notifications", status: 200, ok: true }]);
  });

  it("reports an error status without throwing", async () => {
    await expect(runCronJobs(ENV, fakeFetch(401))).resolves.toEqual([
      { path: "/api/cron/notifications", status: 401, ok: false },
    ]);
  });

  it("reports a network failure without throwing", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });

    await expect(runCronJobs(ENV, fetcher)).resolves.toEqual([
      { path: "/api/cron/notifications", status: null, ok: false, error: "fetch failed" },
    ]);
  });

  it.each([
    ["APP_URL", { ...ENV, APP_URL: "" }],
    ["CRON_SECRET", { ...ENV, CRON_SECRET: "" }],
  ])("refuses to run without %s", async (_, env) => {
    const fetcher = fakeFetch();

    await expect(runCronJobs(env, fetcher)).rejects.toThrow("APP_URL and CRON_SECRET must be set");
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("scheduled handler", () => {
  const controller = { cron: "* * * * *", scheduledTime: Date.now(), noRetry() {} } as ScheduledController;

  it("succeeds when every endpoint answers OK", async () => {
    vi.stubGlobal("fetch", fakeFetch());
    vi.spyOn(console, "log").mockImplementation(() => {});

    await expect(worker.scheduled(controller, ENV)).resolves.toBeUndefined();
    vi.unstubAllGlobals();
  });

  it("fails the run, naming the endpoint, when one fails", async () => {
    vi.stubGlobal("fetch", fakeFetch(500));
    vi.spyOn(console, "log").mockImplementation(() => {});

    await expect(worker.scheduled(controller, ENV)).rejects.toThrow("/api/cron/notifications (500)");
    vi.unstubAllGlobals();
  });
});
