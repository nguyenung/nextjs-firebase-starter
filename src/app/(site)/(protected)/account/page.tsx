import Link from "next/link";

import { Container } from "@/components/Container";
import { requireUser } from "@/lib/auth/guards";
import { listOrdersByUser } from "@/lib/db/order-repository";
import { formatDateTime, formatVnd } from "@/lib/format";
import { orderDetailPath } from "@/lib/orders";
import { getProductByCode } from "@/lib/products";

import { OrderStatusBadge } from "./_components/OrderStatusBadge";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

/** Enough for a starter; add pagination if users collect many orders. */
const RECENT_ORDERS_LIMIT = 50;

export default async function AccountPage() {
  const user = await requireUser();
  const orders = await listOrdersByUser(user.id, RECENT_ORDERS_LIMIT);

  return (
    <Container className="py-16">
      <h1 className="text-2xl font-semibold">Tài khoản</h1>
      <p className="mt-2 text-foreground/70">{user.email}</p>

      <h2 className="mt-10 text-lg font-semibold">Đơn hàng</h2>
      {orders.length === 0 ? (
        <p className="mt-4 text-sm text-foreground/70">
          Bạn chưa có đơn hàng nào.{" "}
          <Link href="/" className="underline">
            Xem các gói
          </Link>
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/5 text-foreground/70">
              <tr>
                <th className="px-4 py-2 font-medium">Mã đơn</th>
                <th className="px-4 py-2 font-medium">Gói</th>
                <th className="px-4 py-2 text-right font-medium">Số tiền</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
                <th className="px-4 py-2 font-medium">Ngày tạo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {orders.map((order) => (
                <tr key={order.orderCode} className="hover:bg-foreground/5">
                  <td className="px-4 py-2 font-medium">
                    <Link href={orderDetailPath(order.orderCode)} className="text-blue-600 underline underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300">
                      {order.orderCode}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{getProductByCode(order.productCode)?.name ?? order.productCode}</td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">{formatVnd(order.amount)}</td>
                  <td className="px-4 py-2">
                    <OrderStatusBadge status={order.status} />
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">{formatDateTime(order.createdAt.toDate())}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Container>
  );
}
