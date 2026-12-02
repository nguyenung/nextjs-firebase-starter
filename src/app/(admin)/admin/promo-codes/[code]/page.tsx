import Link from "next/link";
import { notFound } from "next/navigation";

import { requireAdmin } from "@/lib/auth/guards";
import { listProducts } from "@/lib/db/product-repository";
import { getPromoCode, listRedemptions } from "@/lib/db/promo-code-repository";
import { getUsersByIds } from "@/lib/db/user-repository";
import { formatDateTime, formatVnd } from "@/lib/format";
import { adminOrderPath } from "@/lib/orders";

import { Pagination } from "../../_components/Pagination";
import { pagePosition, parseCursor } from "../../_lib/pagination";
import { PromoCodeForm } from "../_components/PromoCodeForm";
import { PromoStatusBadge } from "../_components/PromoStatusBadge";
import { describeUsage, getPromoStatus } from "../_lib/describe";
import { toFormValues } from "../_lib/form-values";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const PAGE_SIZE = 20;

export default async function EditPromoCodePage({ params, searchParams }: PageProps<"/admin/promo-codes/[code]">) {
  await requireAdmin();
  const { code } = await params;
  const promo = await getPromoCode(code);
  if (!promo) notFound();

  const after = parseCursor((await searchParams).after);
  const [products, redemptionPage] = await Promise.all([
    listProducts(),
    listRedemptions(promo.code, { limit: PAGE_SIZE, after }),
  ]);
  const { items: redemptions, offset, total, nextCursor } = redemptionPage;
  const { page, pageCount } = pagePosition(offset, total, PAGE_SIZE);
  const users = await getUsersByIds(redemptions.map((redemption) => redemption.userId));
  const basePath = `/admin/promo-codes/${promo.code}`;

  return (
    <section className="w-full px-6 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-semibold">{promo.code}</h1>
        <PromoStatusBadge status={getPromoStatus(promo, new Date())} />
        <span className="text-sm text-foreground/60">Đã dùng {describeUsage(promo)}</span>
      </div>

      <PromoCodeForm
        mode="edit"
        initialValues={toFormValues(promo)}
        products={products.map(({ code: productCode, name, active }) => ({ code: productCode, name, active }))}
        redemptionCount={promo.redemptionCount}
      />

      <h2 className="mt-10 text-lg font-semibold">Lượt dùng ({total})</h2>
      {redemptions.length === 0 ? (
        <p className="mt-3 text-sm text-foreground/70">Chưa có đơn nào dùng mã này.</p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/5 text-foreground/70">
              <tr>
                <th className="px-4 py-2 font-medium">Đơn</th>
                <th className="px-4 py-2 font-medium">Khách</th>
                <th className="px-4 py-2 text-right font-medium">Đã giảm</th>
                <th className="px-4 py-2 font-medium">Lúc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {redemptions.map((redemption) => {
                const user = users.get(redemption.userId);
                return (
                  <tr key={redemption.id}>
                    <td className="px-4 py-2 font-medium whitespace-nowrap">
                      {/* The redemption id is the order code */}
                      <Link
                        href={adminOrderPath(redemption.id)}
                        className="text-blue-600 underline underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                      >
                        {redemption.id}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{user?.email ?? user?.name ?? redemption.userId}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{formatVnd(redemption.discount)}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{formatDateTime(redemption.createdAt.toDate())}</td>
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
        firstHref={basePath}
        nextHref={nextCursor ? `${basePath}?after=${nextCursor}` : null}
      />
    </section>
  );
}
