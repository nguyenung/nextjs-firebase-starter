import Form from "next/form";
import Link from "next/link";

import { Button, buttonClasses } from "@/components/Button";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { requireAdmin } from "@/lib/auth/guards";
import { listAllPromoCodes } from "@/lib/db/promo-code-repository";

import { FilterTabs } from "../_components/FilterTabs";
import { Pagination } from "../_components/Pagination";
import { PromoStatusBadge } from "./_components/PromoStatusBadge";
import { setPromoCodeActiveAction } from "./_lib/actions";
import {
  describeConditions,
  describeDiscount,
  describeUsage,
  filterPromoCodes,
  parsePromoStatusFilter,
  PROMO_STATUS_FILTERS,
  type PromoStatusFilter,
} from "./_lib/describe";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const PAGE_SIZE = 20;
/** Safety cap on codes read for in-memory filtering; far above what a site keeps. */
const MAX_PROMO_CODES = 1_000;

function listHref(status: PromoStatusFilter, search: string, page = 1): string {
  const params = new URLSearchParams({ status });
  if (search) params.set("q", search);
  if (page > 1) params.set("page", String(page));
  return `/admin/promo-codes?${params}`;
}

export default async function AdminPromoCodesPage({ searchParams }: PageProps<"/admin/promo-codes">) {
  await requireAdmin();
  const params = await searchParams;
  const status = parsePromoStatusFilter(params.status);
  const search = typeof params.q === "string" ? params.q.trim().toUpperCase().slice(0, 32) : "";
  const requestedPage = typeof params.page === "string" ? Number.parseInt(params.page, 10) : 1;

  const allPromoCodes = await listAllPromoCodes(MAX_PROMO_CODES);
  const { items, counts } = filterPromoCodes(allPromoCodes, { search, status, now: new Date() });
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Number.isInteger(requestedPage) ? Math.min(Math.max(requestedPage, 1), pageCount) : 1;
  const promoCodes = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <section className="w-full px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Mã khuyến mãi</h1>
          <p className="mt-1 text-sm text-foreground/60">Mới tạo trước. Mã không xoá được; tắt mã để ngừng cho dùng.</p>
        </div>
        <Link href="/admin/promo-codes/new" className={buttonClasses()}>
          Tạo mã
        </Link>
      </div>

      {/* next/form navigates on the client, like a link, instead of reloading the page */}
      <Form key={search} action="/admin/promo-codes" className="mt-4 flex max-w-md gap-2" role="search">
        <input type="hidden" name="status" value={status} />
        <input
          name="q"
          defaultValue={search}
          placeholder="Tìm theo mã"
          aria-label="Tìm theo mã"
          autoComplete="off"
          className="h-9 min-w-0 flex-1 rounded-md border border-foreground/20 bg-background px-3 text-sm uppercase placeholder:normal-case"
        />
        <Button type="submit" variant="secondary" size="sm" className="h-9">
          Tìm
        </Button>
        {search && (
          <Link href={listHref(status, "")} className={buttonClasses({ variant: "ghost", size: "sm" })}>
            Xoá
          </Link>
        )}
      </Form>

      <FilterTabs
        label="Lọc theo trạng thái"
        tabs={PROMO_STATUS_FILTERS.map(({ value, label }) => ({
          label,
          href: listHref(value, search),
          active: value === status,
          count: counts[value],
        }))}
      />

      {promoCodes.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">
          {search ? `Không có mã nào bắt đầu bằng "${search}" ở mục này.` : "Không có mã nào ở mục này."}
        </p>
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
                  <tr key={promo.code}>
                    <td className="px-4 py-2">
                      <Link href={`/admin/promo-codes/${promo.code}`} className="font-mono font-medium hover:underline">
                        {promo.code}
                      </Link>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{describeDiscount(promo)}</td>
                    <td className="px-4 py-2 text-xs text-foreground/70">
                      {conditions.length > 0 ? conditions.join(" · ") : "Không"}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{describeUsage(promo)}</td>
                    <td className="px-4 py-2">
                      <PromoStatusBadge status={promo.status} />
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/admin/promo-codes/${promo.code}`}
                          className={buttonClasses({ variant: "secondary", size: "sm" })}
                        >
                          Sửa
                        </Link>
                        <form action={setPromoCodeActiveAction}>
                          <input type="hidden" name="code" value={promo.code} />
                          <input type="hidden" name="active" value={promo.active ? "false" : "true"} />
                          {promo.active ? (
                            <ConfirmSubmitButton
                              variant="ghost"
                              title={`Tắt mã ${promo.code}?`}
                              description="Khách sẽ không dùng được mã này nữa. Các đơn đã tạo không bị ảnh hưởng. Có thể bật lại sau."
                              confirmLabel="Tắt mã"
                              tone="danger"
                            >
                              Tắt
                            </ConfirmSubmitButton>
                          ) : (
                            <ConfirmSubmitButton
                              variant="ghost"
                              title={`Bật mã ${promo.code}?`}
                              description="Khách dùng được mã này ngay khi các điều kiện của mã còn hiệu lực."
                              confirmLabel="Bật mã"
                            >
                              Bật
                            </ConfirmSubmitButton>
                          )}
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
        firstHref={listHref(status, search)}
        nextHref={page < pageCount ? listHref(status, search, page + 1) : null}
      />
    </section>
  );
}
