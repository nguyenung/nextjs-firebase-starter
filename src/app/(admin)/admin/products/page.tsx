import Image from "next/image";
import Link from "next/link";

import { buttonClasses } from "@/components/Button";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { requireAdmin } from "@/lib/auth/guards";
import { listProducts, type Product } from "@/lib/db/product-repository";
import { DISCOUNT_TYPE } from "@/lib/db/types";
import { formatDateTime, formatVnd } from "@/lib/format";
import { getCoverImages } from "@/lib/media/images";
import { getEffectivePrice } from "@/lib/pricing";

import { setProductActiveAction } from "./_lib/actions";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

/** The discount and whether it applies now, ends later or is over; null without a discount. */
function describeDiscount(product: Product, now: Date): { amount: string; when: string } | null {
  const discount = product.discount;
  if (!discount) return null;
  const amount = discount.type === DISCOUNT_TYPE.PERCENT ? `−${discount.value}%` : `−${formatVnd(discount.value)}`;
  if (discount.startsAt && now < discount.startsAt.toDate()) {
    return { amount, when: `Từ ${formatDateTime(discount.startsAt.toDate())}` };
  }
  if (discount.endsAt && now >= discount.endsAt.toDate()) return { amount, when: "Đã hết hạn" };
  return { amount, when: discount.endsAt ? `Đến ${formatDateTime(discount.endsAt.toDate())}` : "Đang áp dụng" };
}

export default async function AdminProductsPage() {
  await requireAdmin();
  const now = new Date();
  const products = await listProducts();
  const covers = await getCoverImages(products);
  const rows = products.map((product) => ({
    product,
    cover: covers.get(product.code),
    effective: getEffectivePrice(product, now),
    discount: describeDiscount(product, now),
  }));

  return (
    <section className="w-full px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Gói</h1>
          <p className="mt-1 text-sm text-foreground/60">
            Gói đã ẩn không hiện ở trang chủ và không mua được; đơn cũ vẫn hiển thị đúng.
          </p>
        </div>
        <Link href="/admin/products/new" className={buttonClasses()}>
          Tạo gói
        </Link>
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">Chưa có gói nào.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/5 text-foreground/70">
              <tr>
                <th className="w-16 px-4 py-2 font-medium">
                  <span className="sr-only">Ảnh</span>
                </th>
                <th className="px-4 py-2 font-medium">Tên</th>
                <th className="px-4 py-2 font-medium">Code</th>
                <th className="px-4 py-2 text-right font-medium">Giá</th>
                <th className="px-4 py-2 font-medium">Giảm giá</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
                <th className="px-4 py-2 text-right font-medium">Thứ tự</th>
                <th className="px-4 py-2 font-medium">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {rows.map(({ product, cover, effective, discount }) => (
                <tr key={product.code} className={product.active ? undefined : "text-foreground/60"}>
                  <td className="px-4 py-2">
                    <div className="relative size-10 overflow-hidden rounded bg-foreground/5">
                      {cover && <Image src={cover.url} alt="" fill sizes="40px" className="object-cover" />}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <Link href={`/admin/products/${product.code}`} className="font-medium hover:underline">
                      {product.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2">
                    <code className="text-xs">{product.code}</code>
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    {formatVnd(product.price)}
                    {effective.discount > 0 && (
                      <span className="block text-xs text-foreground/60">Đang bán {formatVnd(effective.price)}</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {discount ? (
                      <>
                        <span className="font-medium">{discount.amount}</span>
                        <span className="block text-xs text-foreground/60">{discount.when}</span>
                      </>
                    ) : (
                      <span className="text-foreground/50">-</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {product.active ? (
                      <span className="inline-flex rounded-full bg-green-600/15 px-2.5 py-0.5 text-xs font-medium text-green-700 dark:text-green-400">
                        Đang bán
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-foreground/10 px-2.5 py-0.5 text-xs font-medium">
                        Đã ẩn
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">{product.sortOrder}</td>
                  <td className="px-4 py-2">
                    <div className="flex justify-end gap-2">
                      <Link
                        href={`/admin/products/${product.code}`}
                        className={buttonClasses({ variant: "secondary", size: "sm" })}
                      >
                        Sửa
                      </Link>
                      <form action={setProductActiveAction}>
                        <input type="hidden" name="code" value={product.code} />
                        <input type="hidden" name="active" value={product.active ? "false" : "true"} />
                        {product.active ? (
                          <ConfirmSubmitButton
                            variant="ghost"
                            title={`Ẩn gói ${product.name}?`}
                            description="Gói sẽ không hiện ở trang chủ và không mua được nữa. Đơn đã tạo vẫn hiển thị đúng. Có thể hiện lại sau."
                            confirmLabel="Ẩn gói"
                            tone="danger"
                          >
                            Ẩn
                          </ConfirmSubmitButton>
                        ) : (
                          <ConfirmSubmitButton
                            variant="ghost"
                            title={`Hiện gói ${product.name}?`}
                            description="Gói sẽ hiện lại ở trang chủ và mua được ngay."
                            confirmLabel="Hiện gói"
                          >
                            Hiện
                          </ConfirmSubmitButton>
                        )}
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
