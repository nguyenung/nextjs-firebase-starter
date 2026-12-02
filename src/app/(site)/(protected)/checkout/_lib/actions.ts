"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/guards";
import { placeOrder, type OrderPrice } from "@/lib/checkout/place-order";
import { getProduct } from "@/lib/db/product-repository";
import { normalizePromoCode } from "@/lib/pricing";

import { promoRejectionMessage } from "./promo-messages";
import { quotePromoCode } from "./quote-promo";

export type PromoState =
  | { status: "idle" }
  | { status: "applied"; code: string; price: OrderPrice }
  /** `code` is what the customer typed, so the box keeps it. */
  | { status: "error"; message: string; code: string };

export type CheckoutState = { status: "idle" } | { status: "error"; message: string };

const formSchema = z.object({
  productCode: z.string().min(1),
  // Empty means no code
  promoCode: z.string().max(64).transform(normalizePromoCode),
});

function readForm(formData: FormData) {
  return formSchema.safeParse({
    productCode: formData.get("productCode"),
    promoCode: formData.get("promoCode") ?? "",
  });
}

const UNAVAILABLE = "Gói này hiện không bán.";

/**
 * Shows what the order would cost with the typed promo code. A preview only: nothing is reserved,
 * and createCheckoutOrder checks the code again when the order is placed.
 */
export async function previewPromoCode(_previous: PromoState, formData: FormData): Promise<PromoState> {
  const user = await requireUser();

  const parsed = readForm(formData);
  if (!parsed.success) return { status: "error", message: "Mã khuyến mãi không hợp lệ.", code: "" };
  // An empty code removes the applied one
  if (!parsed.data.promoCode) return { status: "idle" };
  const product = await getProduct(parsed.data.productCode);
  if (!product?.active) return { status: "error", message: UNAVAILABLE, code: parsed.data.promoCode };

  return quotePromoCode({ userId: user.id, product, promoCode: parsed.data.promoCode, now: new Date() });
}

/**
 * Creates a pending order for the signed-in user and opens its payment page. Every call creates a
 * new order; an abandoned one stays pending and harmless (its promo redemption stays counted).
 * The user comes from the session and the price is computed here from the stored product and
 * promo code, never from the form; the order keeps how the price was made up. Hidden products
 * cannot be bought, and a code that no longer applies is reported instead of dropped silently.
 */
export async function createCheckoutOrder(_previous: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const user = await requireUser();

  const parsed = readForm(formData);
  const product = parsed.success ? await getProduct(parsed.data.productCode) : null;
  if (!parsed.success || !product?.active) return { status: "error", message: UNAVAILABLE };

  const result = await placeOrder({
    userId: user.id,
    product,
    promoCode: parsed.data.promoCode || null,
    now: new Date(),
  });
  if (result.outcome === "promo_rejected") {
    return { status: "error", message: promoRejectionMessage(result.refusal) };
  }

  redirect(`/payment/${result.orderCode}`);
}
