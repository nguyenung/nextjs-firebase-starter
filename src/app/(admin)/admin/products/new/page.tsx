import { requireAdmin } from "@/lib/auth/guards";
import { getStorageProvider } from "@/lib/storage";

import { ProductForm } from "../_components/ProductForm";
import { EMPTY_PRODUCT_VALUES, PRICE_HINT } from "../_lib/form-values";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function NewProductPage() {
  await requireAdmin();

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Tạo gói</h1>
      <ProductForm
        mode="create"
        initialValues={EMPTY_PRODUCT_VALUES}
        priceHint={PRICE_HINT}
        initialImages={[]}
        storageEnabled={getStorageProvider() !== null}
      />
    </section>
  );
}
