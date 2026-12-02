import Form from "next/form";
import Link from "next/link";

import { Button, buttonClasses } from "@/components/Button";

import type { OrderFilters } from "../_lib/filters";

type Props = {
  filters: OrderFilters;
  /** Every product, hidden ones included. */
  products: { code: string; name: string }[];
  /** Kept as hidden fields, so filtering stays on the same tab and period. */
  period: string;
  attentionOnly: boolean;
  clearHref: string;
};

const inputClasses = "mt-1 h-9 w-full rounded-md border border-foreground/20 bg-background px-3 text-sm";
const labelClasses = "block text-xs text-foreground/70";

/**
 * Filters for the admin order list. A GET form, so the filters live in the URL; next/form submits
 * it with a client-side navigation instead of a full page load (and still works without JavaScript).
 */
export function OrderFilterForm({ filters, products, period, attentionOnly, clearHref }: Props) {
  return (
    <Form
      // Inputs keep what was typed across client navigations; remount when the applied filters
      // change (e.g. "Xoá lọc"), so they show the filters actually in effect
      key={JSON.stringify(filters)}
      action="/admin/orders"
      className="mt-4 grid gap-3 rounded-lg border border-foreground/15 p-4 sm:grid-cols-2 lg:grid-cols-6"
      aria-label="Lọc đơn hàng"
    >
      <input type="hidden" name="period" value={period} />
      {attentionOnly && <input type="hidden" name="attention" value="1" />}
      <div className="lg:col-span-2">
        <label htmlFor="filter-email" className={labelClasses}>
          Email khách
        </label>
        <input
          id="filter-email"
          name="email"
          defaultValue={filters.email}
          placeholder="Nhập đúng email, vd. khach@example.com"
          autoComplete="off"
          className={inputClasses}
        />
      </div>
      <div>
        <label htmlFor="filter-product" className={labelClasses}>
          Gói
        </label>
        <select id="filter-product" name="product" defaultValue={filters.productCode} className={inputClasses}>
          <option value="">Tất cả</option>
          {products.map((product) => (
            <option key={product.code} value={product.code}>
              {product.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="filter-promo" className={labelClasses}>
          Mã khuyến mãi
        </label>
        <input
          id="filter-promo"
          name="promo"
          defaultValue={filters.promoCode}
          placeholder="Nhập đúng mã, vd. WELCOME10"
          autoComplete="off"
          className={`${inputClasses} uppercase placeholder:normal-case`}
        />
      </div>
      <div>
        <label htmlFor="filter-from" className={labelClasses}>
          Từ ngày
        </label>
        <input id="filter-from" name="from" type="date" defaultValue={filters.from} className={inputClasses} />
      </div>
      <div>
        <label htmlFor="filter-to" className={labelClasses}>
          Đến ngày
        </label>
        <input id="filter-to" name="to" type="date" defaultValue={filters.to} className={inputClasses} />
      </div>
      <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-6">
        <Button type="submit" size="sm">
          Lọc
        </Button>
        <Link href={clearHref} className={buttonClasses({ variant: "ghost", size: "sm" })}>
          Xoá lọc
        </Link>
        <p className="text-xs text-foreground/60">Ngày theo giờ Việt Nam. Có ngày thì không dùng kỳ đang chọn.</p>
      </div>
    </Form>
  );
}
