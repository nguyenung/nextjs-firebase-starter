import { describe, expect, it } from "vitest";

import { parseSepayWebhook } from "@/lib/payments/sepay/parse";

// Shape of the example in SePay's webhook docs
const PAYLOAD = {
  id: 92704,
  gateway: "Vietcombank",
  transactionDate: "2024-07-02 11:08:33",
  accountNumber: "1017588888",
  subAccount: "",
  code: null,
  content: "DH123456 chuyen tien",
  transferType: "in",
  transferAmount: 199000,
  accumulated: 105000000,
  referenceCode: "FT24012345678",
  description: "BankAPINotify DH123456 chuyen tien",
};

function parse(payload: unknown) {
  return parseSepayWebhook(JSON.stringify(payload));
}

describe("parseSepayWebhook", () => {
  it("normalizes a documented payload", () => {
    expect(parse(PAYLOAD)).toEqual({
      success: true,
      transaction: {
        id: "92704",
        transferType: "in",
        amount: 199000,
        content: "DH123456 chuyen tien",
        code: null,
        // 11:08:33 in Vietnam (UTC+7)
        transactionDate: new Date("2024-07-02T04:08:33Z"),
        gateway: "Vietcombank",
        accountNumber: "1017588888",
        referenceCode: "FT24012345678",
      },
    });
  });

  it("accepts a numeric string id", () => {
    expect(parse({ ...PAYLOAD, id: "92704" })).toMatchObject({ success: true, transaction: { id: "92704" } });
  });

  it("keeps an outgoing transfer for the processor to skip", () => {
    expect(parse({ ...PAYLOAD, transferType: "out" })).toMatchObject({ transaction: { transferType: "out" } });
  });

  it("tolerates missing optional fields", () => {
    const result = parse({ id: 1, transferType: "in", transferAmount: 1000 });

    expect(result).toEqual({
      success: true,
      transaction: {
        id: "1",
        transferType: "in",
        amount: 1000,
        content: "",
        code: null,
        transactionDate: null,
        gateway: null,
        accountNumber: null,
        referenceCode: null,
      },
    });
  });

  it("turns empty strings into null", () => {
    expect(parse({ ...PAYLOAD, referenceCode: "", code: "" })).toMatchObject({
      transaction: { referenceCode: null, code: null },
    });
  });

  it.each(["2024-07-02", "02/07/2024 11:08:33", "2024-13-45 99:99:99"])("ignores an unparsable date %s", (date) => {
    expect(parse({ ...PAYLOAD, transactionDate: date })).toMatchObject({ transaction: { transactionDate: null } });
  });

  it("rejects a body that is not JSON", () => {
    expect(parseSepayWebhook("id=1&transferType=in")).toEqual({ success: false, error: "Body is not valid JSON" });
  });

  it.each([
    ["no id", { ...PAYLOAD, id: undefined }, "id"],
    ["a non-numeric id", { ...PAYLOAD, id: "abc" }, "id"],
    ["an unknown transfer type", { ...PAYLOAD, transferType: "refund" }, "transferType"],
    ["a zero amount", { ...PAYLOAD, transferAmount: 0 }, "transferAmount"],
    ["a fractional amount", { ...PAYLOAD, transferAmount: 10.5 }, "transferAmount"],
    ["an amount as a string", { ...PAYLOAD, transferAmount: "199000" }, "transferAmount"],
  ])("rejects a payload with %s, naming the field", (_, payload, field) => {
    expect(parse(payload)).toEqual({ success: false, error: `Invalid fields: ${field}` });
  });

  it("rejects a JSON value that is not an object", () => {
    expect(parse([PAYLOAD])).toEqual({ success: false, error: "Invalid fields: (root)" });
  });

  it("never echoes payload values in the error", () => {
    const result = parse({ ...PAYLOAD, transferAmount: "secret-account-1017588888" });

    expect(result).toMatchObject({ success: false });
    expect(JSON.stringify(result)).not.toContain("1017588888");
  });
});
