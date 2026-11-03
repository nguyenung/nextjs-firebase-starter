import { describe, expect, it } from "vitest";

import { formatVnd } from "@/lib/format";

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
