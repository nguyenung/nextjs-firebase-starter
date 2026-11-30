import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { buttonClasses } from "@/components/Button";
import { OrderStatusBadge } from "@/components/OrderStatusBadge";
import { requireAdmin } from "@/lib/auth/guards";
import { listOrders } from "@/lib/db/order-repository";
import { getUsersByIds } from "@/lib/db/user-repository";
import { formatDateTime, formatVnd } from "@/lib/format";
import { adminOrderPath } from "@/lib/orders";
import { getProductByCode } from "@/lib/products";

import { PeriodSelect } from "../_components/PeriodSelect";
import { getPeriodStart, parseStatsPeriod, STATS_PERIOD_LABELS } from "../_lib/period";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const PAGE_SIZE = 20;

const countFormatter = new Intl.NumberFormat("vi-VN");

/** The `after` cursor is an order code; anything else (e.g. a `/`, which breaks a document path) is ignored. */
function parseCursor(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : null;
}

export default async function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdmin();
  const params = await searchParams;
  const period = parseStatsPeriod(params.period);
  const after = parseCursor(params.after);
  const { orders, offset, total, nextCursor } = await listOrders({
    limit: PAGE_SIZE,
    after,
    since: getPeriodStart(period, new Date()),
  });
  const users = await getUsersByIds(orders.map((order) => order.userId));

  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section className="w-full px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Đơn hàng</h1>
        <PeriodSelect value={period} />
      </div>
      <p className="mt-1 text-sm text-foreground/60">
        {countFormatter.format(total)} đơn ({STATS_PERIOD_LABELS[period].toLowerCase()}, theo ngày tạo). Mới nhất
        trước.
      </p>

      {orders.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">Không có đơn hàng nào trong khoảng thời gian này.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/5 text-foreground/70">
              <tr>
                <th className="px-4 py-2 font-medium">Mã đơn</th>
                <th className="px-4 py-2 font-medium">Khách hàng</th>
                <th className="px-4 py-2 font-medium">Gói</th>
                <th className="px-4 py-2 text-right font-medium">Giá</th>
                <th className="px-4 py-2 text-right font-medium">Đã trả</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
                <th className="px-4 py-2 font-medium">Ngày tạo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {orders.map((order) => {
                const user = users.get(order.userId);
                return (
                  <tr key={order.orderCode}>
                    <td className="px-4 py-2 font-medium whitespace-nowrap">
                      <Link
                        href={adminOrderPath(order.orderCode)}
                        className="text-blue-600 underline underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                      >
                        {order.orderCode}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{user?.email ?? user?.name ?? order.userId}</td>
                    <td className="px-4 py-2">{getProductByCode(order.productCode)?.name ?? order.productCode}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{formatVnd(order.amount)}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{formatVnd(order.paidAmount)}</td>
                    <td className="px-4 py-2">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{formatDateTime(order.createdAt.toDate())}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Cursor pagination goes forward only; "first page" replaces a "previous" link */}
      <nav className="mt-4 flex flex-wrap items-center justify-end gap-3" aria-label="Phân trang">
        <span className="text-sm text-foreground/70">
          Trang {page} / {pageCount}
        </span>
        {after && (
          <Link href={`/admin/orders?period=${period}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>
            Về trang đầu
          </Link>
        )}
        {nextCursor && (
          <Link
            href={`/admin/orders?period=${period}&after=${nextCursor}`}
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            Trang sau
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </nav>
    </section>
  );
}
