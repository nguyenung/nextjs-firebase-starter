/** Cron endpoints of the web app, called on every trigger. Add more as the app grows. */
export const CRON_PATHS = ["/api/cron/notifications"] as const;

/** The web app's cron handlers run on Vercel; give up well before the trigger's next run. */
const REQUEST_TIMEOUT_MS = 25_000;

export type Env = {
  /** Origin of the web app, e.g. `https://example.com`. */
  APP_URL: string;
  /** Same value as the web app's CRON_SECRET; sent as a Bearer token. */
  CRON_SECRET: string;
};

export type CronResult = { path: string; status: number | null; ok: boolean; error?: string };

/**
 * Calls every cron endpoint in parallel. One failing endpoint does not stop the others; failures
 * are returned, not thrown, so each is logged with its own path.
 */
export async function runCronJobs(env: Env, fetcher: typeof fetch = fetch): Promise<CronResult[]> {
  if (!env.APP_URL || !env.CRON_SECRET) {
    throw new Error("APP_URL and CRON_SECRET must be set");
  }
  const origin = env.APP_URL.replace(/\/+$/, "");

  return Promise.all(
    CRON_PATHS.map(async (path): Promise<CronResult> => {
      try {
        const response = await fetcher(`${origin}${path}`, {
          headers: { authorization: `Bearer ${env.CRON_SECRET}` },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        return { path, status: response.status, ok: response.ok };
      } catch (error) {
        return { path, status: null, ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
}

export default {
  async scheduled(controller, env) {
    const results = await runCronJobs(env);
    const failed = results.filter((result) => !result.ok);

    console.log(JSON.stringify({ cron: controller.cron, results }));
    // Marks the run as failed in Cloudflare's dashboard, so failures are visible and alertable
    if (failed.length > 0) {
      throw new Error(`Cron endpoints failed: ${failed.map((result) => `${result.path} (${result.status ?? result.error})`).join(", ")}`);
    }
  },
} satisfies ExportedHandler<Env>;
