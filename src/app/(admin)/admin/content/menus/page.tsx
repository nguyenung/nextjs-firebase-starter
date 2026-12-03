import { requireAdmin } from "@/lib/auth/guards";
import { getSiteMenus } from "@/lib/db/menu-repository";
import { listPages } from "@/lib/db/page-repository";

import { MenuEditor, type PageOption } from "./_components/MenuEditor";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function MenusPage() {
  await requireAdmin();
  const [menus, pages] = await Promise.all([getSiteMenus(), listPages()]);
  const pageOptions: PageOption[] = pages
    .map((page) => ({ slug: page.slug, title: page.title, published: page.published }))
    .sort((a, b) => a.title.localeCompare(b.title, "vi"));

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Menu</h1>
      <p className="mt-1 text-sm text-foreground/60">
        Menu đầu trang hiện cạnh logo, menu chân trang hiện ở cuối mọi trang. Mục trỏ tới trang nháp sẽ ẩn cho đến
        khi trang được đăng.
      </p>
      <MenuEditor initialMenus={menus} pages={pageOptions} />
    </section>
  );
}
