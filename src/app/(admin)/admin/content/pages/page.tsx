import { ExternalLink } from "lucide-react";
import Link from "next/link";

import { buttonClasses } from "@/components/Button";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { requireAdmin } from "@/lib/auth/guards";
import { listPages } from "@/lib/db/page-repository";
import { formatDateTime } from "@/lib/format";

import { deletePageAction, setPagePublishedAction } from "./_lib/actions";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function AdminPagesPage() {
  await requireAdmin();
  const pages = await listPages();

  return (
    <section className="w-full px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Trang</h1>
          <p className="mt-1 text-sm text-foreground/60">
            Trang nội dung như giới thiệu, chính sách. Trang đã đăng xem được tại /slug.
          </p>
        </div>
        <Link href="/admin/content/pages/new" className={buttonClasses()}>
          Tạo trang
        </Link>
      </div>

      {pages.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">Chưa có trang nào.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/5 text-foreground/70">
              <tr>
                <th className="px-4 py-2 font-medium">Tiêu đề</th>
                <th className="px-4 py-2 font-medium">Slug</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
                <th className="px-4 py-2 font-medium">Sửa lần cuối</th>
                <th className="px-4 py-2 font-medium">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {pages.map((page) => (
                <tr key={page.slug} className={page.published ? undefined : "text-foreground/60"}>
                  <td className="px-4 py-2">
                    <Link href={`/admin/content/pages/${page.slug}`} className="font-medium hover:underline">
                      {page.title}
                    </Link>
                  </td>
                  <td className="px-4 py-2">
                    <code className="text-xs">/{page.slug}</code>
                  </td>
                  <td className="px-4 py-2">
                    {page.published ? (
                      <span className="inline-flex rounded-full bg-green-600/15 px-2.5 py-0.5 text-xs font-medium text-green-700 dark:text-green-400">
                        Đã đăng
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-foreground/10 px-2.5 py-0.5 text-xs font-medium">Nháp</span>
                    )}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">{formatDateTime(page.updatedAt.toDate())}</td>
                  <td className="px-4 py-2">
                    <div className="flex justify-end gap-2">
                      <Link
                        href={`/admin/content/pages/${page.slug}`}
                        className={buttonClasses({ variant: "secondary", size: "sm" })}
                      >
                        Sửa
                      </Link>
                      {page.published && (
                        <Link
                          href={`/${page.slug}`}
                          target="_blank"
                          rel="noopener"
                          className={buttonClasses({ variant: "ghost", size: "sm" })}
                        >
                          Xem
                          <ExternalLink className="size-3.5" aria-hidden />
                        </Link>
                      )}
                      <form action={setPagePublishedAction}>
                        <input type="hidden" name="slug" value={page.slug} />
                        <input type="hidden" name="published" value={page.published ? "false" : "true"} />
                        {page.published ? (
                          <ConfirmSubmitButton
                            variant="ghost"
                            title={`Ẩn trang ${page.title}?`}
                            description={`Trang trở về nháp: /${page.slug} sẽ không xem được nữa. Có thể đăng lại sau.`}
                            confirmLabel="Ẩn trang"
                            tone="danger"
                          >
                            Ẩn
                          </ConfirmSubmitButton>
                        ) : (
                          <ConfirmSubmitButton
                            variant="ghost"
                            title={`Đăng trang ${page.title}?`}
                            description={`Trang sẽ xem được ngay tại /${page.slug}.`}
                            confirmLabel="Đăng trang"
                          >
                            Đăng
                          </ConfirmSubmitButton>
                        )}
                      </form>
                      <form action={deletePageAction}>
                        <input type="hidden" name="slug" value={page.slug} />
                        <ConfirmSubmitButton
                          variant="ghost"
                          title={`Xoá trang ${page.title}?`}
                          description={`Trang bị xoá hẳn, không khôi phục được; /${page.slug} sẽ báo không tìm thấy. Muốn tạm ẩn thì dùng Ẩn.`}
                          confirmLabel="Xoá trang"
                          tone="danger"
                        >
                          Xoá
                        </ConfirmSubmitButton>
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
