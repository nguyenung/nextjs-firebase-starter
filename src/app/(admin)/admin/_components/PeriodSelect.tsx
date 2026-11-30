"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

import { STATS_PERIOD_LABELS, type StatsPeriod } from "../_lib/period";

/** Picks the dashboard's time range; it lives in the URL (`?period=`), so it survives reloads and links. */
export function PeriodSelect({ value }: { value: StatsPeriod }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-foreground/70">Thời gian</span>
      <select
        value={value}
        disabled={isPending}
        onChange={(event) => startTransition(() => router.replace(`${pathname}?period=${event.target.value}`))}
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
