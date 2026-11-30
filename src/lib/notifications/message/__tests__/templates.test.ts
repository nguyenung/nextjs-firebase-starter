import { describe, expect, it } from "vitest";

import { NOTIFICATION_TEMPLATE } from "@/lib/db/types";
import { renderMessage } from "@/lib/notifications/message/templates";

describe("renderMessage: admin_payment_received", () => {
  it.each([
    ["paid", "Hoàn thành"],
    ["partial", "Thanh toán 1 phần"],
    ["overpaid", "Hoàn thành, chuyển dư"],
  ])("renders the amount, %s status, order code and customer", (status, label) => {
    const text = renderMessage(NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED, {
      orderCode: "DH123456",
      amount: 199000,
      status,
      customer: "an@example.com",
    });

    expect(text.split("\n")).toEqual([
      expect.stringMatching(/^Đã nhận thanh toán 199\.000/),
      `Trạng thái: ${label}`,
      "Mã đơn: DH123456",
      "Khách hàng: an@example.com",
    ]);
  });

  it("omits the status and customer lines when they are missing", () => {
    const text = renderMessage(NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED, { orderCode: "DH1", amount: 1000 });

    expect(text.split("\n")).toEqual([expect.stringContaining("1.000"), "Mã đơn: DH1"]);
  });

  it("rejects an unknown status", () => {
    expect(() =>
      renderMessage(NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED, { orderCode: "DH1", amount: 1000, status: "pending" }),
    ).toThrow();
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
