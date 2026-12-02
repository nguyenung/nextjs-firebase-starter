import { TriangleAlert } from "lucide-react";
import Link from "next/link";

import { OrderStatusBadge } from "@/components/OrderStatusBadge";
import { requireAdmin } from "@/lib/auth/guards";
import { listOrders } from "@/lib/db/order-repository";
import type { Page } from "@/lib/db/pagination";
import { listProducts } from "@/lib/db/product-repository";
import type { OrderDocument } from "@/lib/db/types";
import { findUserIdByEmail, getUsersByIds } from "@/lib/db/user-repository";
import { formatDateTime, formatVnd } from "@/lib/format";
import { adminOrderPath } from "@/lib/orders";

import { FilterTabs } from "../_components/FilterTabs";
import { Pagination } from "../_components/Pagination";
import { PeriodSelect } from "../_components/PeriodSelect";
import { pagePosition, parseCursor } from "../_lib/pagination";
import { getPeriodStart, STATS_PERIOD_LABELS, type StatsPeriod } from "../_lib/period";
import { getStatsPeriod } from "../_lib/saved-period";
import { OrderFilterForm } from "./_components/OrderFilterForm";
import {
  describeDateRange,
  EMPTY_ORDER_FILTERS,
  getDateRange,
  hasOrderFilters,
  orderFilterParams,
  parseOrderFilters,
  type OrderFilters,
} from "./_lib/filters";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const PAGE_SIZE = 20;

const countFormatter = new Intl.NumberFormat("vi-VN");

function listHref(period: StatsPeriod, attentionOnly: boolean, filters: OrderFilters, after?: string): string {
  const params = new URLSearchParams([["period", period], ...orderFilterParams(filters)]);
  if (attentionOnly) params.set("attention", "1");
  if (after) params.set("after", after);
  return `/admin/orders?${params}`;
}

const EMPTY_PAGE: Page<OrderDocument> = { items: [], offset: 0, total: 0, nextCursor: null };

export default async function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdmin();
  const params = await searchParams;
  const period = await getStatsPeriod(params.period);
  const after = parseCursor(params.after);
  const attentionOnly = params.attention === "1";
  const filters = parseOrderFilters(params);
  // A date range, when set, replaces the period
  const dateRange = getDateRange(filters);
  const [products, userId] = await Promise.all([
    listProducts(),
    filters.email ? findUserIdByEmail(filters.email) : null,
  ]);
  const unknownEmail = filters.email !== "" && userId === null;

  const { items: orders, offset, total, nextCursor } = unknownEmail
    ? EMPTY_PAGE
    : await listOrders({
        limit: PAGE_SIZE,
        after,
        since: dateRange ? dateRange.since : getPeriodStart(period, new Date()),
        until: dateRange?.until ?? null,
        needsAttention: attentionOnly,
        userId,
        productCode: filters.productCode || null,
        promoCode: filters.promoCode || null,
      });
  const users = await getUsersByIds(orders.map((order) => order.userId));
  const rangeLabel = describeDateRange(filters) ?? STATS_PERIOD_LABELS[period].toLowerCase();

  const { page, pageCount } = pagePosition(offset, total, PAGE_SIZE);

  return (
    <section className="w-full px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Đơn hàng</h1>
        <PeriodSelect value={period} />
      </div>
      <FilterTabs
        label="Lọc đơn"
        tabs={[
          { label: "Tất cả", active: !attentionOnly, href: listHref(period, false, filters) },
          { label: "Cần xử lý", active: attentionOnly, href: listHref(period, true, filters) },
        ]}
      />
      <OrderFilterForm
        filters={filters}
        products={products.map(({ code, name }) => ({ code, name }))}
        period={period}
        attentionOnly={attentionOnly}
        clearHref={listHref(period, attentionOnly, EMPTY_ORDER_FILTERS)}
      />
      <p className="mt-3 text-sm text-foreground/60">
        {unknownEmail
          ? `Không có khách nào dùng email ${filters.email}.`
          : `${countFormatter.format(total)} đơn ${attentionOnly ? "cần xử lý " : ""}${hasOrderFilters(filters) ? "khớp bộ lọc " : ""}(${rangeLabel}, theo ngày tạo). Mới nhất trước.`}
      </p>

      {orders.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">Không có đơn hàng nào.</p>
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
                    <td className="px-4 py-2">
                      {order.productName ?? order.productCode}
                      {order.promoCode && (
                        <span className="block font-mono text-xs text-foreground/60">{order.promoCode}</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{formatVnd(order.amount)}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{formatVnd(order.paidAmount)}</td>
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-1.5">
                        <OrderStatusBadge status={order.status} overpaidBy={order.paidAmount - order.amount} />
                        {order.needsAttention && (
                          <TriangleAlert className="size-4 text-amber-600" aria-label="Cần xử lý" />
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{formatDateTime(order.createdAt.toDate())}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pagination
        page={page}
        pageCount={pageCount}
        firstHref={listHref(period, attentionOnly, filters)}
        nextHref={nextCursor ? listHref(period, attentionOnly, filters, nextCursor) : null}
      />
    </section>
  );
}
