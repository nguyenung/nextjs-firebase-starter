"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { STATS_PERIOD_COOKIE, UI_PREFERENCE_MAX_AGE_SECONDS } from "@/lib/ui-preferences";

import { STATS_PERIOD_LABELS, type StatsPeriod } from "../_lib/period";

/**
 * Picks the time range. It goes in the URL (`?period=`), so reloads and shared links keep it, and
 * in a cookie, so admin pages opened without it (e.g. back from an order) start from the last choice.
 */
export function PeriodSelect({ value }: { value: StatsPeriod }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-foreground/70">Thời gian</span>
      <select
        value={value}
        disabled={isPending}
        onChange={(event) => {
          // Keep other filters; drop the page cursor, which belongs to the old period
          const params = new URLSearchParams(searchParams);
          params.set("period", event.target.value);
          document.cookie = `${STATS_PERIOD_COOKIE}=${event.target.value}; path=/; max-age=${UI_PREFERENCE_MAX_AGE_SECONDS}; samesite=lax`;
          params.delete("after");
          startTransition(() => router.replace(`${pathname}?${params}`));
        }}
        className="h-9 rounded-md border border-foreground/20 bg-background px-2 disabled:opacity-50"
      >
        {Object.entries(STATS_PERIOD_LABELS).map(([period, label]) => (
          <option key={period} value={period}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
