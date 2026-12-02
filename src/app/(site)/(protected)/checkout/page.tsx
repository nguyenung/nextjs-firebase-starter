import { notFound } from "next/navigation";

import { Container } from "@/components/Container";
import { requireUser } from "@/lib/auth/guards";
import { ProductPrice } from "@/components/ProductPrice";
import { getEffectivePrice } from "@/lib/pricing";
import { getProduct } from "@/lib/db/product-repository";

import { CheckoutButton } from "./_components/CheckoutButton";
import { createCheckoutOrder } from "./_lib/actions";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  const user = await requireUser();
  const { product: productCode } = await searchParams;
  // Read directly, not through the home page cache: only products on sale now can be bought
  const product = typeof productCode === "string" ? await getProduct(productCode) : null;
  if (!product?.active) notFound();
  // Same pricing as order creation; the action prices it again when the order is placed
  const { listPrice, price, percentOff } = getEffectivePrice(product, new Date());

  return (
    <Container className="max-w-md py-16">
      <h1 className="text-2xl font-semibold">Thanh toán</h1>

      <div className="mt-6 rounded-lg border border-foreground/15 p-6">
        <h2 className="font-medium">{product.name}</h2>
        <p className="mt-1 text-sm text-foreground/70">{product.description}</p>
        <ProductPrice listPrice={listPrice} price={price} percentOff={percentOff} />
        <p className="mt-4 text-sm text-foreground/70">Tài khoản: {user.email}</p>

        <form action={createCheckoutOrder} className="mt-6">
          <input type="hidden" name="productCode" value={product.code} />
          <CheckoutButton />
        </form>
      </div>
    </Container>
  );
}
