import Link from "next/link";

import { Button, buttonClasses } from "@/components/Button";
import { requireAdmin } from "@/lib/auth/guards";
import { listProducts } from "@/lib/db/product-repository";
import { formatVnd } from "@/lib/format";

import { setProductActiveAction } from "./_lib/actions";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function AdminProductsPage() {
  await requireAdmin();
  const products = await listProducts();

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

      {products.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">Chưa có gói nào.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/5 text-foreground/70">
              <tr>
                <th className="px-4 py-2 font-medium">Tên</th>
                <th className="px-4 py-2 font-medium">Code</th>
                <th className="px-4 py-2 text-right font-medium">Giá</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
                <th className="px-4 py-2 text-right font-medium">Thứ tự</th>
                <th className="px-4 py-2 font-medium">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {products.map((product) => (
                <tr key={product.code} className={product.active ? undefined : "text-foreground/60"}>
                  <td className="px-4 py-2">
                    <Link href={`/admin/products/${product.code}`} className="font-medium hover:underline">
                      {product.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2">
                    <code className="text-xs">{product.code}</code>
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">{formatVnd(product.price)}</td>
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
                        <Button type="submit" variant="ghost" size="sm">
                          {product.active ? "Ẩn" : "Hiện"}
                        </Button>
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
