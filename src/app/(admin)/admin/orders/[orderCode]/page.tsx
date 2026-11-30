import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { OrderStatusBadge } from "@/components/OrderStatusBadge";
import { requireAdmin } from "@/lib/auth/guards";
import { listNotificationJobsByOrder } from "@/lib/db/notification-job-repository";
import { getOrderByCode } from "@/lib/db/order-repository";
import { listPaymentTransactionsByOrder } from "@/lib/db/payment-transaction-repository";
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_JOB_STATUS,
  NOTIFICATION_TEMPLATE,
  type NotificationChannel,
  type NotificationJobStatus,
  type NotificationTemplate,
} from "@/lib/db/types";
import { getUserById } from "@/lib/db/user-repository";
import { formatDateTime, formatVnd } from "@/lib/format";
import { getProductByCode } from "@/lib/products";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  [NOTIFICATION_CHANNEL.EMAIL]: "Email",
  [NOTIFICATION_CHANNEL.MESSAGE]: "Telegram",
};

const TEMPLATE_LABELS: Record<NotificationTemplate, string> = {
  [NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED]: "Báo khách đã nhận tiền",
  [NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED]: "Báo admin đã nhận tiền",
};

const JOB_STATUS_LABELS: Record<NotificationJobStatus, string> = {
  [NOTIFICATION_JOB_STATUS.QUEUED]: "Đang chờ",
  [NOTIFICATION_JOB_STATUS.PROCESSING]: "Đang gửi",
  [NOTIFICATION_JOB_STATUS.SENT]: "Đã gửi",
  [NOTIFICATION_JOB_STATUS.DRY_RUN]: "Dry-run (không gửi thật)",
  [NOTIFICATION_JOB_STATUS.FAILED]: "Thất bại",
};

export default async function AdminOrderDetailPage({ params }: PageProps<"/admin/orders/[orderCode]">) {
  await requireAdmin();
  const { orderCode } = await params;
  const order = await getOrderByCode(orderCode);
  if (!order) notFound();

  const [user, transactions, jobs] = await Promise.all([
    getUserById(order.userId),
    listPaymentTransactionsByOrder(orderCode),
    listNotificationJobsByOrder(orderCode),
  ]);
  const product = getProductByCode(order.productCode);
  const balance = order.paidAmount - order.amount;
  const transactionsTotal = transactions.reduce((sum, transaction) => sum + transaction.amount, 0);

  return (
    <section className="w-full max-w-5xl px-6 py-8">
      <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Đơn hàng
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Đơn {orderCode}</h1>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card title="Thanh toán">
          <Row label="Giá" value={formatVnd(order.amount)} />
          <Row label="Đã nhận" value={formatVnd(order.paidAmount)} />
          {balance < 0 && <Row label="Còn thiếu" value={formatVnd(-balance)} />}
          {balance > 0 && <Row label="Chuyển dư (cần hoàn)" value={formatVnd(balance)} />}
          <Row label="Thanh toán đủ lúc" value={order.paidAt ? formatDateTime(order.paidAt.toDate()) : "Chưa"} />
        </Card>

        <Card title="Khách hàng">
          <Row label="Email" value={user?.email ?? "Không có"} />
          <Row label="Tên" value={user?.name ?? "Không có"} />
          <Row label="User ID" value={<code className="text-xs">{order.userId}</code>} />
          {!user && <p className="py-2 text-sm text-amber-700 dark:text-amber-400">Không tìm thấy document user.</p>}
        </Card>

        <Card title="Đơn hàng">
          <Row label="Gói" value={product ? `${product.name} (${product.code})` : order.productCode} />
          <Row label="Tạo lúc" value={formatDateTime(order.createdAt.toDate())} />
          <Row label="Cập nhật lúc" value={formatDateTime(order.updatedAt.toDate())} />
        </Card>
      </div>

      <h2 className="mt-10 text-lg font-semibold">Giao dịch ({transactions.length})</h2>
      {transactions.length === 0 ? (
        <p className="mt-3 text-sm text-foreground/70">Chưa nhận được giao dịch nào cho đơn này.</p>
      ) : (
        <Table
          headers={["SePay ID", "Thời gian (ngân hàng)", "Số tiền", "Ngân hàng", "Tài khoản nhận", "Mã tham chiếu", "Nội dung"]}
          rows={transactions.map((transaction) => [
            <code key="id" className="text-xs">
              {transaction.id}
            </code>,
            formatDateTime(transaction.transactionDate.toDate()),
            <span key="amount" className="tabular-nums">
              {formatVnd(transaction.amount)}
            </span>,
            transaction.gateway ?? "-",
            transaction.accountNumber ?? "-",
            transaction.referenceCode ?? "-",
            <span key="content" className="break-all">
              {transaction.content || "-"}
            </span>,
          ])}
        />
      )}
      {transactions.length > 0 && transactionsTotal !== order.paidAmount && (
        <p role="alert" className="mt-2 text-sm text-amber-700 dark:text-amber-400">
          Tổng giao dịch ({formatVnd(transactionsTotal)}) khác số tiền đã nhận của đơn ({formatVnd(order.paidAmount)}).
        </p>
      )}

      <h2 className="mt-10 text-lg font-semibold">Thông báo ({jobs.length})</h2>
      {jobs.length === 0 ? (
        <p className="mt-3 text-sm text-foreground/70">Chưa có thông báo nào.</p>
      ) : (
        <Table
          headers={["Kênh", "Nội dung", "Gửi tới", "Trạng thái", "Số lần thử", "Gửi lúc", "Lỗi gần nhất"]}
          rows={jobs.map((job) => [
            CHANNEL_LABELS[job.channel],
            TEMPLATE_LABELS[job.template],
            job.to ?? "Chat admin",
            JOB_STATUS_LABELS[job.status],
            job.attemptCount,
            job.sentAt ? formatDateTime(job.sentAt.toDate()) : "-",
            <span key="error" className="break-all text-xs">
              {job.lastError ?? "-"}
            </span>,
          ])}
        />
      )}
    </section>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-foreground/15 p-5">
      <h2 className="font-semibold">{title}</h2>
      <dl className="mt-3 divide-y divide-foreground/10 text-sm">{children}</dl>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-foreground/70">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-lg border border-foreground/15">
      <table className="w-full text-left text-sm">
        <thead className="bg-foreground/5 text-foreground/70">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-4 py-2 font-medium whitespace-nowrap">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-foreground/10">
          {rows.map((cells, rowIndex) => (
            <tr key={rowIndex}>
              {cells.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-4 py-2 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
