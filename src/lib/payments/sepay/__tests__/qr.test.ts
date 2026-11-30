import { describe, expect, it } from "vitest";

import { buildSepayQrUrl } from "@/lib/payments/sepay/qr";

describe("buildSepayQrUrl", () => {
  it("encodes the account, amount and memo for SePay's QR service", () => {
    const url = new URL(
      buildSepayQrUrl({ bankCode: "MBBank", accountNumber: "0123456789", amount: 199_000, description: "DH00000042" }),
    );

    expect(url.origin + url.pathname).toBe("https://qr.sepay.vn/img");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      acc: "0123456789",
      bank: "MBBank",
      amount: "199000",
      des: "DH00000042",
      template: "compact",
    });
  });

  it("escapes values", () => {
    const url = buildSepayQrUrl({ bankCode: "A&B", accountNumber: "1", amount: 1, description: "x y" });

    expect(url).toContain("bank=A%26B");
    expect(url).toContain("des=x+y");
  });
});
