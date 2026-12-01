import "server-only";

import { cookies } from "next/headers";

import { STATS_PERIOD_COOKIE } from "@/lib/ui-preferences";

import { resolveStatsPeriod, type StatsPeriod } from "./period";

/** The period for this request: the URL's `period` param, else the one saved by PeriodSelect. */
export async function getStatsPeriod(param: unknown): Promise<StatsPeriod> {
  return resolveStatsPeriod(param, (await cookies()).get(STATS_PERIOD_COOKIE)?.value);
}
