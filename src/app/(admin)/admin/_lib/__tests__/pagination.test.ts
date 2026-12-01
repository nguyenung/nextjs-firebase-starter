import { describe, expect, it } from "vitest";

import { pagePosition, parseCursor } from "@/app/(admin)/admin/_lib/pagination";

describe("parseCursor", () => {
  it.each(["DH00000042", "aBc123_-XyZ"])("accepts the id %s", (value) => {
    expect(parseCursor(value)).toBe(value);
  });

  it.each([undefined, "", "a/b", "../x", ["DH1"], "x".repeat(129)])("ignores %s", (value) => {
    expect(parseCursor(value)).toBeNull();
  });
});

describe("pagePosition", () => {
  it.each([
    [0, 45, 20, { page: 1, pageCount: 3 }],
    [20, 45, 20, { page: 2, pageCount: 3 }],
    [40, 45, 20, { page: 3, pageCount: 3 }],
    [0, 40, 20, { page: 1, pageCount: 2 }],
    [0, 0, 20, { page: 1, pageCount: 1 }],
  ])("offset %i of %i items, %i per page", (offset, total, pageSize, expected) => {
    expect(pagePosition(offset, total, pageSize)).toEqual(expected);
  });
});
