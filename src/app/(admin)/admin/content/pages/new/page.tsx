import { requireAdmin } from "@/lib/auth/guards";
import { getStorageProvider } from "@/lib/storage";

import { PageForm } from "../_components/PageForm";
import { EMPTY_PAGE_VALUES } from "../_lib/form-values";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function NewContentPage() {
  await requireAdmin();

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Tạo trang</h1>
      <PageForm mode="create" initialValues={EMPTY_PAGE_VALUES} imagesEnabled={getStorageProvider() !== null} />
    </section>
  );
}
