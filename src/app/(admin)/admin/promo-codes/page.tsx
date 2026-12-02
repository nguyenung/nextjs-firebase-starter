import Link from "next/link";

import { Button, buttonClasses } from "@/components/Button";
import { requireAdmin } from "@/lib/auth/guards";
import { listPromoCodes } from "@/lib/db/promo-code-repository";

import { Pagination } from "../_components/Pagination";
import { pagePosition, parseCursor } from "../_lib/pagination";
import { PromoStatusBadge } from "./_components/PromoStatusBadge";
import { setPromoCodeActiveAction } from "./_lib/actions";
import { describeConditions, describeDiscount, describeUsage, getPromoStatus } from "./_lib/describe";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const PAGE_SIZE = 20;

export default async function AdminPromoCodesPage({ searchParams }: PageProps<"/admin/promo-codes">) {
  await requireAdmin();
  const after = parseCursor((await searchParams).after);
  const { items: promoCodes, offset, total, nextCursor } = await listPromoCodes({ limit: PAGE_SIZE, after });
  const { page, pageCount } = pagePosition(offset, total, PAGE_SIZE);
  const now = new Date();

  return (
    <section className="w-full px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Mã khuyến mãi</h1>
          <p className="mt-1 text-sm text-foreground/60">
            {total} mã. Mới tạo trước. Mã không xoá được; tắt mã để ngừng cho dùng.
          </p>
        </div>
        <Link href="/admin/promo-codes/new" className={buttonClasses()}>
          Tạo mã
        </Link>
      </div>

      {promoCodes.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">Chưa có mã nào.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/5 text-foreground/70">
              <tr>
                <th className="px-4 py-2 font-medium">Mã</th>
                <th className="px-4 py-2 font-medium">Mức giảm</th>
                <th className="px-4 py-2 font-medium">Điều kiện</th>
                <th className="px-4 py-2 text-right font-medium">Đã dùng</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
                <th className="px-4 py-2 font-medium">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {promoCodes.map((promo) => {
                const conditions = describeConditions(promo);
                return (
                  <tr key={promo.id}>
                    <td className="px-4 py-2">
                      <Link href={`/admin/promo-codes/${promo.id}`} className="font-mono font-medium hover:underline">
                        {promo.id}
                      </Link>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{describeDiscount(promo)}</td>
                    <td className="px-4 py-2 text-xs text-foreground/70">
                      {conditions.length > 0 ? conditions.join(" · ") : "Không"}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{describeUsage(promo)}</td>
                    <td className="px-4 py-2">
                      <PromoStatusBadge status={getPromoStatus(promo, now)} />
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/admin/promo-codes/${promo.id}`}
                          className={buttonClasses({ variant: "secondary", size: "sm" })}
                        >
                          Sửa
                        </Link>
                        <form action={setPromoCodeActiveAction}>
                          <input type="hidden" name="code" value={promo.id} />
                          <input type="hidden" name="active" value={promo.active ? "false" : "true"} />
                          <Button type="submit" variant="ghost" size="sm">
                            {promo.active ? "Tắt" : "Bật"}
                          </Button>
                        </form>
                      </div>
                    </td>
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
        firstHref="/admin/promo-codes"
        nextHref={nextCursor ? `/admin/promo-codes?after=${nextCursor}` : null}
      />
    </section>
  );
}
