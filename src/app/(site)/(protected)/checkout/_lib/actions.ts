"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/guards";
import { createOrder, type NewOrder } from "@/lib/db/order-repository";
import { getProduct } from "@/lib/db/product-repository";
import { generateOrderCode } from "@/lib/payments/order-code";
import { getEffectivePrice } from "@/lib/pricing";

/** Collisions are rare (1 in 10^8 per existing order), so a few attempts are plenty. */
const MAX_ORDER_CODE_ATTEMPTS = 5;

const checkoutSchema = z.object({ productCode: z.string().min(1) });

/**
 * Creates a pending order for the signed-in user and opens its payment page. Every call creates a
 * new order; an abandoned one stays pending and harmless. The user comes from the session and the
 * amount from the product and its discount as stored now, never from the form; the order keeps how
 * the price was made up. Hidden products cannot be bought.
 */
export async function createCheckoutOrder(formData: FormData): Promise<void> {
  const user = await requireUser();

  const parsed = checkoutSchema.safeParse({ productCode: formData.get("productCode") });
  const product = parsed.success ? await getProduct(parsed.data.productCode) : null;
  if (!product?.active) throw new Error("Unknown product");

  // Priced now, from the stored product: never from the form or a cached page
  const { listPrice, discount, price } = getEffectivePrice(product, new Date());
  const orderCode = await createOrderWithUniqueCode({
    userId: user.id,
    productCode: product.code,
    productName: product.name,
    listPrice,
    productDiscount: discount,
    amount: price,
  });

  redirect(`/payment/${orderCode}`);
}

async function createOrderWithUniqueCode(order: Omit<NewOrder, "orderCode">) {
  for (let attempt = 0; attempt < MAX_ORDER_CODE_ATTEMPTS; attempt++) {
    const orderCode = generateOrderCode();
    if ((await createOrder({ ...order, orderCode })) === "created") return orderCode;
  }
  throw new Error(`Could not find a free order code after ${MAX_ORDER_CODE_ATTEMPTS} attempts`);
}
