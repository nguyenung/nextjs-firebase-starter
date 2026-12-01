import Link from "next/link";

import { requireAdmin } from "@/lib/auth/guards";
import { listPaymentTransactions } from "@/lib/db/payment-transaction-repository";
import { PAYMENT_TRANSACTION_STATUS } from "@/lib/db/types";
import { formatDateTime, formatVnd } from "@/lib/format";
import { adminOrderPath } from "@/lib/orders";

import { Pagination } from "../_components/Pagination";
import { TransactionStatusBadge } from "../_components/TransactionStatusBadge";
import { pagePosition, parseCursor } from "../_lib/pagination";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const PAGE_SIZE = 20;

const countFormatter = new Intl.NumberFormat("vi-VN");

const LINK_CLASS = "text-blue-600 underline underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300";

function listHref(unmatchedOnly: boolean): string {
  return unmatchedOnly ? "/admin/transactions?status=unmatched" : "/admin/transactions";
}

export default async function AdminTransactionsPage({ searchParams }: PageProps<"/admin/transactions">) {
  await requireAdmin();
  const params = await searchParams;
  const unmatchedOnly = params.status === "unmatched";
  const after = parseCursor(params.after);
  const { items: transactions, offset, total, nextCursor } = await listPaymentTransactions({
    limit: PAGE_SIZE,
    after,
    unmatchedOnly,
  });
  const { page, pageCount } = pagePosition(offset, total, PAGE_SIZE);
  const base = listHref(unmatchedOnly);

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Giao dịch</h1>

      <nav className="mt-4 flex gap-1 text-sm" aria-label="Lọc giao dịch">
        {[
          { label: "Tất cả", active: !unmatchedOnly, href: listHref(false) },
          { label: "Không khớp", active: unmatchedOnly, href: listHref(true) },
        ].map(({ label, active, href }) => (
          <Link
            key={label}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 ${active ? "bg-foreground text-background" : "hover:bg-foreground/5"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <p className="mt-3 text-sm text-foreground/60">
        {countFormatter.format(total)} giao dịch{unmatchedOnly ? " chưa gắn được với đơn nào" : ""}. Mới nhận trước.
      </p>

      {transactions.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">Không có giao dịch nào.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/5 text-foreground/70">
              <tr>
                <th className="px-4 py-2 font-medium">SePay ID</th>
                <th className="px-4 py-2 font-medium">Nhận lúc</th>
                <th className="px-4 py-2 text-right font-medium">Số tiền</th>
                <th className="px-4 py-2 font-medium">Nội dung</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
                <th className="px-4 py-2 font-medium">Đơn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {transactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td className="px-4 py-2 font-medium">
                    <Link href={`/admin/transactions/${transaction.id}`} className={LINK_CLASS}>
                      {transaction.id}
                    </Link>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">{formatDateTime(transaction.createdAt.toDate())}</td>
                  <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{formatVnd(transaction.amount)}</td>
                  <td className="max-w-xs truncate px-4 py-2" title={transaction.content}>
                    {transaction.content || "-"}
                  </td>
                  <td className="px-4 py-2">
                    <TransactionStatusBadge status={transaction.status} />
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {transaction.status === PAYMENT_TRANSACTION_STATUS.MATCHED && transaction.orderCode ? (
                      <Link href={adminOrderPath(transaction.orderCode)} className={LINK_CLASS}>
                        {transaction.orderCode}
                      </Link>
                    ) : (
                      "-"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination
        page={page}
        pageCount={pageCount}
        firstHref={base}
        nextHref={nextCursor ? `${base}${unmatchedOnly ? "&" : "?"}after=${nextCursor}` : null}
      />
    </section>
  );
}
