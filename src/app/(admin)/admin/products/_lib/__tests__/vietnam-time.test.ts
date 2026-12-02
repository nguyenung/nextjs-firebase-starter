import { describe, expect, it } from "vitest";

import { parseVietnamDateTime, toVietnamDateTimeInput } from "@/app/(admin)/admin/products/_lib/vietnam-time";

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
