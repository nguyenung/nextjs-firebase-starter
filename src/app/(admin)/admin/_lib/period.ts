/** Time ranges the dashboard can show. Each runs from the start of the current week, month, or year. */
export const STATS_PERIOD = {
  WEEK: "week",
  MONTH: "month",
  YEAR: "year",
  ALL: "all",
} as const;

export type StatsPeriod = (typeof STATS_PERIOD)[keyof typeof STATS_PERIOD];

export const DEFAULT_STATS_PERIOD: StatsPeriod = STATS_PERIOD.MONTH;

export const STATS_PERIOD_LABELS: Record<StatsPeriod, string> = {
  [STATS_PERIOD.WEEK]: "Tuần này",
  [STATS_PERIOD.MONTH]: "Tháng này",
  [STATS_PERIOD.YEAR]: "Năm nay",
  [STATS_PERIOD.ALL]: "Toàn thời gian",
};

function asStatsPeriod(value: unknown): StatsPeriod | null {
  return Object.values(STATS_PERIOD).find((period) => period === value) ?? null;
}

/** Reads the `period` search param; anything unknown falls back to the default. */
export function parseStatsPeriod(value: unknown): StatsPeriod {
  return asStatsPeriod(value) ?? DEFAULT_STATS_PERIOD;
}

/**
 * The period to show: the URL's when it names one (a shared link, a dashboard tile), else the
 * last one picked (kept in a cookie until sign-out), else the default.
 */
export function resolveStatsPeriod(param: unknown, saved: string | undefined): StatsPeriod {
  return asStatsPeriod(param) ?? asStatsPeriod(saved) ?? DEFAULT_STATS_PERIOD;
}

// The business runs on Vietnam time (UTC+7, no daylight saving), wherever the server is
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Start of the period in Vietnam time, or null for all time. Weeks start on Monday.
 * E.g. for "month" on 2026-11-30 10:00 UTC: 2026-11-01 00:00 +07:00.
 */
export function getPeriodStart(period: StatsPeriod, now: Date): Date | null {
  // Shift so the UTC getters read Vietnam's calendar date
  const local = new Date(now.getTime() + VIETNAM_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();

  let localStart: number;
  switch (period) {
    case STATS_PERIOD.ALL:
      return null;
    case STATS_PERIOD.YEAR:
      localStart = Date.UTC(year, 0, 1);
      break;
    case STATS_PERIOD.MONTH:
      localStart = Date.UTC(year, month, 1);
      break;
    case STATS_PERIOD.WEEK: {
      const daysSinceMonday = (local.getUTCDay() + 6) % 7;
      localStart = Date.UTC(year, month, local.getUTCDate()) - daysSinceMonday * DAY_MS;
      break;
    }
  }
  return new Date(localStart - VIETNAM_OFFSET_MS);
}
