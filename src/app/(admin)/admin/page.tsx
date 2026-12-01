import { requireAdmin } from "@/lib/auth/guards";
import { countOrdersByStatus, countOrdersNeedingAttention } from "@/lib/db/order-repository";
import { countUnmatchedPaymentTransactions, sumMatchedPaymentAmount } from "@/lib/db/payment-transaction-repository";
import { ORDER_STATUS } from "@/lib/db/types";
import { countUsers } from "@/lib/db/user-repository";
import { formatVnd } from "@/lib/format";

import { PeriodSelect } from "./_components/PeriodSelect";
import { StatTile } from "./_components/StatTile";
import { getPeriodStart, STATS_PERIOD } from "./_lib/period";
import { getStatsPeriod } from "./_lib/saved-period";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const countFormatter = new Intl.NumberFormat("vi-VN");

export default async function AdminDashboardPage({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const period = await getStatsPeriod((await searchParams).period);
  const since = getPeriodStart(period, new Date());

  const [orders, needsAction, revenue, unmatched, users] = await Promise.all([
    countOrdersByStatus(since),
    countOrdersNeedingAttention(),
    sumMatchedPaymentAmount(since),
    countUnmatchedPaymentTransactions(),
    countUsers(since),
  ]);

  const pending = orders[ORDER_STATUS.PENDING];
  const partial = orders[ORDER_STATUS.PARTIAL];
  const paid = orders[ORDER_STATUS.PAID];
  const overpaid = orders[ORDER_STATUS.OVERPAID];
  const count = (value: number) => countFormatter.format(value);
  const isAllTime = period === STATS_PERIOD.ALL;

  return (
    <section className="w-full px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <PeriodSelect value={period} />
      </div>
      <p className="mt-1 text-sm text-foreground/60">
        {isAllTime
          ? "Toàn bộ dữ liệu."
          : "Đơn và người dùng tính theo ngày tạo, tiền tính theo lúc nhận, giờ Việt Nam."}
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Doanh thu" value={formatVnd(revenue)} hint="Tiền đã nhận vào đơn, kể cả chuyển dư" />
        <StatTile label={isAllTime ? "Tổng đơn" : "Đơn mới"} value={count(pending + partial + paid + overpaid)} />
        <StatTile label="Đã thanh toán" value={count(paid + overpaid)} hint="Đã trả đủ, kể cả chuyển dư" />
        <StatTile label="Chờ thanh toán" value={count(pending)} hint="Chưa nhận được tiền" />
        <StatTile
          label="Cần xử lý"
          value={count(needsAction)}
          hint="Đơn thiếu hoặc dư tiền chưa xử lý, mọi thời điểm"
          needsAttention={needsAction > 0}
          href="/admin/orders?period=all&attention=1"
        />
        <StatTile
          label="Giao dịch không khớp"
          value={count(unmatched)}
          hint="Tiền vào chưa gắn được với đơn nào, mọi thời điểm"
          needsAttention={unmatched > 0}
          href="/admin/transactions?status=unmatched"
        />
        <StatTile label={isAllTime ? "Người dùng" : "Người dùng mới"} value={count(users)} />
      </div>
    </section>
  );
}
