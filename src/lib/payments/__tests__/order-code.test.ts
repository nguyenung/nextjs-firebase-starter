import { randomInt } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import { generateOrderCode } from "@/lib/payments/order-code";

vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return { ...actual, randomInt: vi.fn(actual.randomInt) };
});

afterEach(() => {
  vi.mocked(randomInt).mockClear();
});

describe("generateOrderCode", () => {
  it("returns the prefix and 8 digits", () => {
    for (let i = 0; i < 100; i++) {
      expect(generateOrderCode()).toMatch(/^DH\d{8}$/);
    }
  });

  it("pads small numbers with leading zeros", () => {
    vi.mocked(randomInt).mockReturnValueOnce(42 as never);

    expect(generateOrderCode()).toBe("DH00000042");
  });

  it("draws from the full 8-digit range", () => {
    generateOrderCode();

    expect(randomInt).toHaveBeenCalledWith(0, 100_000_000);
  });
});

