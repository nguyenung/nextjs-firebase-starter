import { notFound } from "next/navigation";

import { requireAdmin } from "@/lib/auth/guards";
import { getProduct } from "@/lib/db/product-repository";
import { getMediaItems } from "@/lib/media/images";
import { getStorageProvider } from "@/lib/storage";

import { ProductForm } from "../_components/ProductForm";
import { PRICE_HINT, toFormValues } from "../_lib/form-values";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function EditProductPage({ params }: PageProps<"/admin/products/[code]">) {
  await requireAdmin();
  const { code } = await params;
  const product = await getProduct(code);
  if (!product) notFound();
  const images = await getMediaItems(product.imageIds ?? []);

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">{product.name}</h1>
      <p className="mt-1 text-sm text-foreground/60">{product.active ? "Đang bán" : "Đã ẩn"}</p>
      <ProductForm
        mode="edit"
        initialValues={toFormValues(product)}
        priceHint={PRICE_HINT}
        initialImages={images}
        storageEnabled={getStorageProvider() !== null}
      />
    </section>
  );
}
