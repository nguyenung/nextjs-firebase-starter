import { describe, expect, it } from "vitest";

import { NOTIFICATION_TEMPLATE } from "@/lib/db/types";
import { renderEmail } from "@/lib/notifications/email/templates";

describe("renderEmail: payment_received", () => {
  it("renders the order code and the formatted amount", () => {
    const email = renderEmail(NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED, {
      orderCode: "DH123456",
      amount: 199000,
      name: "An",
    });

    expect(email.subject).toBe("Đã nhận thanh toán cho đơn DH123456");
    expect(email.text).toContain("Chào An,");
    expect(email.text).toContain("199.000");
    expect(email.html).toContain("<strong>DH123456</strong>");
  });

  it("greets generically without a name", () => {
    const email = renderEmail(NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED, { orderCode: "DH1", amount: 1000 });

    expect(email.text.startsWith("Chào bạn,")).toBe(true);
  });

  it("escapes HTML in user-provided values", () => {
    const email = renderEmail(NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED, {
      orderCode: "DH1",
      amount: 1000,
      name: '<script>alert("x")</script>',
    });

    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
  });

  it("rejects invalid data", () => {
    expect(() => renderEmail(NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED, { orderCode: "DH1" })).toThrow();
    expect(() => renderEmail(NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED, { orderCode: "", amount: 1000 })).toThrow();
  });
});

describe("renderEmail: other templates", () => {
  it("rejects a template that is not an email template", () => {
    expect(() => renderEmail(NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED, { orderCode: "DH1" })).toThrow(
      /not an email template/,
    );
  });
});
