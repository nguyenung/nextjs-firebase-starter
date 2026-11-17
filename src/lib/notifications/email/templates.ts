import "server-only";

import { z } from "zod";

import { NOTIFICATION_TEMPLATE, type NotificationTemplate } from "@/lib/db/types";
import { formatVnd } from "@/lib/format";

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

// Job data is stored as a loose map, so each template validates the fields it reads
const paymentReceivedSchema = z.object({
  orderCode: z.string().min(1),
  amount: z.number().int().nonnegative(),
  name: z.string().optional(),
});

function renderPaymentReceived(data: z.infer<typeof paymentReceivedSchema>): RenderedEmail {
  const greeting = data.name?.trim() ? `Chào ${data.name.trim()},` : "Chào bạn,";
  const amount = formatVnd(data.amount);

  return {
    subject: `Đã nhận thanh toán cho đơn ${data.orderCode}`,
    html: layout(`
      <p>${escapeHtml(greeting)}</p>
      <p>Chúng tôi đã nhận được thanh toán <strong>${escapeHtml(amount)}</strong> cho đơn
        <strong>${escapeHtml(data.orderCode)}</strong>.</p>
      <p>Cảm ơn bạn đã sử dụng dịch vụ.</p>
    `),
    text: [greeting, "", `Chúng tôi đã nhận được thanh toán ${amount} cho đơn ${data.orderCode}.`, "", "Cảm ơn bạn đã sử dụng dịch vụ."].join("\n"),
  };
}

const EMAIL_TEMPLATES: Partial<Record<NotificationTemplate, (data: unknown) => RenderedEmail>> = {
  [NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED]: (data) => renderPaymentReceived(paymentReceivedSchema.parse(data)),
};

/**
 * Renders the email for a notification job. Throws when the template is not an email template
 * or its data is invalid: retrying cannot fix either, so the processor should fail the job.
 */
export function renderEmail(template: NotificationTemplate, data: unknown): RenderedEmail {
  const render = EMAIL_TEMPLATES[template];
  if (!render) throw new Error(`"${template}" is not an email template`);
  return render(data);
}

function layout(body: string): string {
  return `<div style="font-family: Arial, sans-serif; color: #111827; line-height: 1.6; max-width: 640px; margin: 0 auto;">${body}</div>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
