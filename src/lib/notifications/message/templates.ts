import "server-only";

import { z } from "zod";

import { NOTIFICATION_TEMPLATE, ORDER_STATUS, type NotificationTemplate } from "@/lib/db/types";
import { formatVnd } from "@/lib/format";

/** Order status after the payment, as the admin reads it. */
const PAYMENT_STATUS_LABELS = {
  [ORDER_STATUS.PAID]: "Hoàn thành",
  [ORDER_STATUS.PARTIAL]: "Thanh toán 1 phần",
  [ORDER_STATUS.OVERPAID]: "Hoàn thành, chuyển dư",
} as const;

// Job data is stored as a loose map, so each template validates the fields it reads
const adminPaymentReceivedSchema = z.object({
  orderCode: z.string().min(1),
  amount: z.number().int().nonnegative(),
  /** Order status after this payment; optional so jobs queued before it existed still render. */
  status: z.enum([ORDER_STATUS.PAID, ORDER_STATUS.PARTIAL, ORDER_STATUS.OVERPAID]).optional(),
  /** Who paid, e.g. the user's email; optional because sign-in may not provide one. */
  customer: z.string().optional(),
});

function renderAdminPaymentReceived(data: z.infer<typeof adminPaymentReceivedSchema>): string {
  return [
    `Đã nhận thanh toán ${formatVnd(data.amount)}`,
    ...(data.status ? [`Trạng thái: ${PAYMENT_STATUS_LABELS[data.status]}`] : []),
    `Mã đơn: ${data.orderCode}`,
    ...(data.customer?.trim() ? [`Khách hàng: ${data.customer.trim()}`] : []),
  ].join("\n");
}

const MESSAGE_TEMPLATES: Partial<Record<NotificationTemplate, (data: unknown) => string>> = {
  [NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED]: (data) =>
    renderAdminPaymentReceived(adminPaymentReceivedSchema.parse(data)),
};

/**
 * Renders the plain-text message for a notification job. Throws when the template is not a
 * message template or its data is invalid: retrying cannot fix either, so the processor should fail the job.
 */
export function renderMessage(template: NotificationTemplate, data: unknown): string {
  const render = MESSAGE_TEMPLATES[template];
  if (!render) throw new Error(`"${template}" is not a message template`);
  return render(data);
}
