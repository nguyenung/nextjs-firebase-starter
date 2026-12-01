// Small per-browser UI choices kept in cookies, so server-rendered pages start from them. No secrets:
// the client writes these too. They belong to the signed-in person and are cleared on sign-out.

/** Time range picked on the admin dashboard and order list. */
export const STATS_PERIOD_COOKIE = "admin_stats_period";

/** One year; sign-out clears it sooner. */
export const UI_PREFERENCE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

/** Every preference cookie, deleted together with the session on sign-out. */
export const UI_PREFERENCE_COOKIES = [STATS_PERIOD_COOKIE] as const;
