import { describe, expect, it } from "vitest";

import { endsAfterStart, vietnamDateTimeField } from "@/app/(admin)/admin/_lib/form-fields";
import { parseVietnamDateTime, toVietnamDateTimeInput } from "@/app/(admin)/admin/_lib/vietnam-time";

describe("Vietnam datetime-local values", () => {
  it("reads a value as UTC+7", () => {
    expect(parseVietnamDateTime("2026-12-01T09:30")?.toISOString()).toBe("2026-12-01T02:30:00.000Z");
    expect(parseVietnamDateTime("2026-01-01T03:00")?.toISOString()).toBe("2025-12-31T20:00:00.000Z");
  });

  it.each(["", "2026-12-01", "2026-12-01 09:30", "2026-02-30T10:00", "2026-12-01T24:00", "2026-13-01T10:00"])(
    "rejects %j",
    (value) => {
      expect(parseVietnamDateTime(value)).toBeNull();
    },
  );

  it("writes a moment back in Vietnam time", () => {
    expect(toVietnamDateTimeInput(new Date("2026-12-01T02:30:00Z"))).toBe("2026-12-01T09:30");
    expect(toVietnamDateTimeInput(new Date("2025-12-31T20:00:00Z"))).toBe("2026-01-01T03:00");
  });
});

describe("vietnamDateTimeField", () => {
  it("reads a start as the beginning of its minute and an end as the whole minute", () => {
    expect(vietnamDateTimeField("Bắt đầu").parse("2026-12-01T00:00")).toEqual(new Date("2026-11-30T17:00:00.000Z"));
    expect(vietnamDateTimeField("Kết thúc", { end: true }).parse("2026-12-31T23:59")).toEqual(
      new Date("2026-12-31T16:59:59.999Z"),
    );
  });

  it("treats an empty value as no bound", () => {
    expect(vietnamDateTimeField("Bắt đầu").parse("  ")).toBeNull();
  });

  it("writes an end back as the minute it was typed", () => {
    expect(toVietnamDateTimeInput(new Date("2026-12-31T16:59:59.999Z"))).toBe("2026-12-31T23:59");
  });
});

describe("endsAfterStart", () => {
  const start = new Date("2026-12-01T03:00:00.000Z");
  it.each([
    ["the next minute", "2026-12-01T03:01:59.999Z", true],
    ["the same minute", "2026-12-01T03:00:59.999Z", false],
    ["an earlier minute", "2026-12-01T02:59:59.999Z", false],
  ])("is %s → %s", (_, end, expected) => {
    expect(endsAfterStart(start, new Date(end))).toBe(expected);
  });
});
