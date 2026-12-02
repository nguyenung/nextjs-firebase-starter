import { ORDER_STATUS, type OrderStatus } from "@/lib/db/types";
import { formatVnd } from "@/lib/format";

const STATUS_STYLES: Record<OrderStatus, { label: string; className: string }> = {
  [ORDER_STATUS.PENDING]: { label: "Chờ thanh toán", className: "bg-foreground/10 text-foreground" },
  [ORDER_STATUS.PARTIAL]: { label: "Thanh toán 1 phần", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  [ORDER_STATUS.PAID]: { label: "Đã thanh toán", className: "bg-green-600/15 text-green-700 dark:text-green-400" },
  [ORDER_STATUS.OVERPAID]: { label: "Đã thanh toán (dư)", className: "bg-green-600/15 text-green-700 dark:text-green-400" },
};

type Props = {
  status: OrderStatus;
  /** VND paid beyond the order amount; when given, an overpaid badge names it ("dư 449 ₫"). */
  overpaidBy?: number;
};

export function OrderStatusBadge({ status, overpaidBy }: Props) {
  const { className } = STATUS_STYLES[status];
  const label =
    status === ORDER_STATUS.OVERPAID && overpaidBy !== undefined && overpaidBy > 0
      ? `Đã thanh toán (dư ${formatVnd(overpaidBy)})`
      : STATUS_STYLES[status].label;
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}>
      {label}
    </span>
  );
}
