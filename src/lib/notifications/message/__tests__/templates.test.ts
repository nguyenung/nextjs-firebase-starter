import { describe, expect, it } from "vitest";

import { NOTIFICATION_TEMPLATE } from "@/lib/db/types";
import { renderMessage } from "@/lib/notifications/message/templates";

describe("renderMessage: admin_payment_received", () => {
  it("renders the amount, order code and customer", () => {
    const text = renderMessage(NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED, {
      orderCode: "DH123456",
      amount: 199000,
      customer: "an@example.com",
    });

    expect(text.split("\n")).toEqual([
      expect.stringContaining("199.000"),
      "Đơn: DH123456",
      "Khách: an@example.com",
    ]);
  });

  it("omits the customer line when there is none", () => {
    const text = renderMessage(NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED, { orderCode: "DH1", amount: 1000 });

    expect(text).not.toContain("Khách");
  });

  it("rejects invalid data", () => {
    expect(() =>
      renderMessage(NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED, { orderCode: "DH1", amount: "1000" }),
    ).toThrow();
  });

  it("rejects an email template", () => {
    expect(() =>
      renderMessage(NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED, { orderCode: "DH1", amount: 1000 }),
    ).toThrow('"payment_received" is not a message template');
  });
});
