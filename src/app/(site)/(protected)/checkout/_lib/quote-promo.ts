import "server-only";

import { quoteOrder } from "@/lib/checkout/place-order";
import type { Product } from "@/lib/db/product-repository";

import type { PromoState } from "./actions";
import { promoRejectionMessage } from "./promo-messages";

/**
 * The promo box state for a code: applied with its price, or the reason it does not apply. Used by
 * the Apply action and by the page when the code comes from the URL (`?promo=`), so a reload shows
 * the same result.
 */
export async function quotePromoCode(input: {
  userId: string;
  product: Product;
  promoCode: string;
  now: Date;
}): Promise<PromoState> {
  const quote = await quoteOrder(input);
  if (!quote.ok) return { status: "error", message: promoRejectionMessage(quote), code: input.promoCode };
  return { status: "applied", code: input.promoCode, price: quote.price };
}
