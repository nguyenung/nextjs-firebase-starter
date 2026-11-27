"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/guards";
import { createOrder } from "@/lib/db/order-repository";
import { generateOrderCode } from "@/lib/payments/order-code";
import { getProductByCode } from "@/lib/products";

/** Collisions are rare (1 in 10^8 per existing order), so a few attempts are plenty. */
const MAX_ORDER_CODE_ATTEMPTS = 5;

const checkoutSchema = z.object({ productCode: z.string().min(1) });

/**
 * Creates a pending order for the signed-in user and opens its payment page. Every call creates a
 * new order; an abandoned one stays pending and harmless. The user and the amount come from the
 * session and the product config, never from the form.
 */
export async function createCheckoutOrder(formData: FormData): Promise<void> {
  const user = await requireUser();

  const parsed = checkoutSchema.safeParse({ productCode: formData.get("productCode") });
  const product = parsed.success ? getProductByCode(parsed.data.productCode) : null;
  if (!product) throw new Error("Unknown product");

  const orderCode = await createOrderWithUniqueCode({
    userId: user.id,
    productCode: product.code,
    amount: product.price,
  });

  redirect(`/payment/${orderCode}`);
}

async function createOrderWithUniqueCode(order: { userId: string; productCode: string; amount: number }) {
  for (let attempt = 0; attempt < MAX_ORDER_CODE_ATTEMPTS; attempt++) {
    const orderCode = generateOrderCode();
    if ((await createOrder({ ...order, orderCode })) === "created") return orderCode;
  }
  throw new Error(`Could not find a free order code after ${MAX_ORDER_CODE_ATTEMPTS} attempts`);
}
