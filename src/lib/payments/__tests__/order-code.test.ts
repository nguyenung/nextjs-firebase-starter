import { randomInt } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import { findOrderCode, generateOrderCode } from "@/lib/payments/order-code";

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


describe("findOrderCode", () => {
  it.each([
    ["DH00000042", "DH00000042"],
    ["CT DEN:0123 DH00000042 chuyen tien", "DH00000042"],
    ["dh00000042 thanh toan", "DH00000042"],
    ["MBVCB.123.DH00000042.CT tu 0123", "DH00000042"],
    ["DH00000042-Nguyen Van A", "DH00000042"],
    ["DH00000042 DH00000043", "DH00000042"],
  ])("finds the code in %s", (text, code) => {
    expect(findOrderCode(text)).toBe(code);
  });

  it.each([
    ["no code", "chuyen tien"],
    ["too few digits", "DH1234567"],
    ["too many digits", "DH123456789"],
    ["letters glued before", "XDH12345678"],
    ["digits glued before", "0DH12345678"],
    ["an empty memo", ""],
    ["no memo", null],
  ])("returns null for %s", (_, text) => {
    expect(findOrderCode(text)).toBeNull();
  });
});
