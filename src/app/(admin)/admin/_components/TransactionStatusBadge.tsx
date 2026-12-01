import { PAYMENT_TRANSACTION_STATUS, type PaymentTransactionStatus } from "@/lib/db/types";

const STATUS_STYLES: Record<PaymentTransactionStatus, { label: string; className: string }> = {
  [PAYMENT_TRANSACTION_STATUS.MATCHED]: {
    label: "Đã khớp đơn",
    className: "bg-green-600/15 text-green-700 dark:text-green-400",
  },
  [PAYMENT_TRANSACTION_STATUS.UNMATCHED]: {
    label: "Không khớp",
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  },
  [PAYMENT_TRANSACTION_STATUS.IGNORED]: { label: "Đã bỏ qua", className: "bg-foreground/10 text-foreground" },
};

export function TransactionStatusBadge({ status }: { status: PaymentTransactionStatus }) {
  const { label, className } = STATUS_STYLES[status];
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}>
      {label}
    </span>
  );
}
