import { describe, expect, it } from "vitest";

import { getAuthErrorMessage } from "@/lib/auth/error-messages";

const FALLBACK = "Đăng nhập không thành công. Vui lòng thử lại sau.";

describe("getAuthErrorMessage", () => {
  it("maps a known Firebase Auth error code", () => {
    expect(getAuthErrorMessage({ code: "auth/popup-blocked" })).toBe(
      "Trình duyệt đã chặn cửa sổ đăng nhập. Hãy cho phép popup và thử lại.",
    );
  });

  it.each([
    ["an unknown code", { code: "auth/something-new" }],
    ["a plain Error (its message may be technical)", new Error("internal details")],
    ["a non-string code", { code: 42 }],
    ["null", null],
  ])("falls back to a generic message for %s", (_, error) => {
    expect(getAuthErrorMessage(error)).toBe(FALLBACK);
  });
});
