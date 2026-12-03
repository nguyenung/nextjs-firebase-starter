import { describe, expect, it } from "vitest";

import { formatBytes, formatDateTime, formatVnd } from "@/lib/format";

describe("formatVnd", () => {
  it.each([
    [0, "0 ₫"],
    [500000, "500.000 ₫"],
    [1250000, "1.250.000 ₫"],
  ])("formats %i as %s", (amount, expected) => {
    // Intl separates the number and symbol with a no-break space
    expect(formatVnd(amount).replace(/ /g, " ")).toBe(expected);
  });
});

describe("formatDateTime", () => {
  it("shows the time in Vietnam whatever the server time zone", () => {
    const text = formatDateTime(new Date("2026-11-30T10:15:00Z"));

    expect(text).toContain("17:15");
    expect(text).toContain("30/11/2026");
  });
});

describe("formatBytes", () => {
  it.each([
    [512, "512 B"],
    [1536, "1,5 KB"],
    [5 * 1024 * 1024, "5 MB"],
  ])("formats %d bytes as %s", (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected);
  });
});

