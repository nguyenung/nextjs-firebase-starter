import { requireAdmin } from "@/lib/auth/guards";
import { listProducts } from "@/lib/db/product-repository";

import { PromoCodeForm } from "../_components/PromoCodeForm";
import { EMPTY_PROMO_CODE_VALUES } from "../_lib/form-values";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function NewPromoCodePage() {
  await requireAdmin();
  const products = (await listProducts()).map(({ code, name, active }) => ({ code, name, active }));

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Tạo mã khuyến mãi</h1>
      <PromoCodeForm mode="create" initialValues={EMPTY_PROMO_CODE_VALUES} products={products} />
    </section>
  );
}
