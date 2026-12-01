import { describe, expect, it } from "vitest";

import {
  DEFAULT_STATS_PERIOD,
  getPeriodStart,
  parseStatsPeriod,
  resolveStatsPeriod,
} from "@/app/(admin)/admin/_lib/period";

// Monday 2026-11-30, 17:00 in Vietnam
const NOW = new Date("2026-11-30T10:00:00Z");

describe("getPeriodStart", () => {
  it.each([
    ["week", NOW, "2026-11-29T17:00:00.000Z"], // Mon 30 Nov 00:00 +07
    ["month", NOW, "2026-10-31T17:00:00.000Z"], // 1 Nov 00:00 +07
    ["year", NOW, "2025-12-31T17:00:00.000Z"], // 1 Jan 2026 00:00 +07
  ] as const)("starts the %s at midnight Vietnam time", (period, now, expected) => {
    expect(getPeriodStart(period, now)?.toISOString()).toBe(expected);
  });

  it("returns null for all time", () => {
    expect(getPeriodStart("all", NOW)).toBeNull();
  });

  it("goes back to Monday from a Sunday", () => {
    // Sunday 2026-11-29, 12:00 in Vietnam
    expect(getPeriodStart("week", new Date("2026-11-29T05:00:00Z"))?.toISOString()).toBe("2026-11-22T17:00:00.000Z");
  });

  it("uses Vietnam's date when UTC is still on the previous day", () => {
    // 1 Dec 2026 06:00 in Vietnam is 30 Nov 23:00 UTC: already December
    const now = new Date("2026-11-30T23:00:00Z");

    expect(getPeriodStart("month", now)?.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(getPeriodStart("week", now)?.toISOString()).toBe("2026-11-29T17:00:00.000Z");
  });

  it("crosses a month boundary for a week", () => {
    // Wednesday 2026-12-02 in Vietnam: the week started Monday 30 Nov
    expect(getPeriodStart("week", new Date("2026-12-02T03:00:00Z"))?.toISOString()).toBe("2026-11-29T17:00:00.000Z");
  });
});

describe("parseStatsPeriod", () => {
  it.each(["week", "month", "year", "all"])("accepts %s", (value) => {
    expect(parseStatsPeriod(value)).toBe(value);
  });

  it.each([undefined, "", "decade", ["week"]])("falls back to the default for %s", (value) => {
    expect(parseStatsPeriod(value)).toBe(DEFAULT_STATS_PERIOD);
  });
});

describe("resolveStatsPeriod", () => {
  it("prefers the period in the URL", () => {
    expect(resolveStatsPeriod("all", "year")).toBe("all");
  });

  it("falls back to the saved choice when the URL has none or an unknown one", () => {
    expect(resolveStatsPeriod(undefined, "year")).toBe("year");
    expect(resolveStatsPeriod("decade", "week")).toBe("week");
  });

  it("falls back to the default when neither is valid", () => {
    expect(resolveStatsPeriod(undefined, undefined)).toBe(DEFAULT_STATS_PERIOD);
    expect(resolveStatsPeriod(undefined, "forever")).toBe(DEFAULT_STATS_PERIOD);
  });
});
