import "server-only";

import { createOrderInTransaction, getOrderByCodeInTransaction } from "@/lib/db/order-repository";
import type { Product } from "@/lib/db/product-repository";
import {
  countUserRedemptions,
  countUserRedemptionsInTransaction,
  getPromoCode,
  getPromoCodeInTransaction,
  recordRedemptionInTransaction,
  type PromoCode,
} from "@/lib/db/promo-code-repository";
import { getAdminDb } from "@/lib/firebase/admin";
import { generateOrderCode } from "@/lib/payments/order-code";
import { evaluatePromoCode, getEffectivePrice, type PromoRefusal } from "@/lib/pricing";

/** Collisions are rare (1 in 10^8 per existing order), so a few attempts are plenty. */
export const MAX_ORDER_CODE_ATTEMPTS = 5;

export type OrderPrice = {
  listPrice: number;
  productDiscount: number;
  promoCode: string | null;
  promoDiscount: number;
  /** What the customer pays. */
  amount: number;
};

export type PriceQuote = { ok: true; price: OrderPrice } | PromoRefusal;

export type PlaceOrderResult =
  | { outcome: "created"; orderCode: string; price: OrderPrice }
  | { outcome: "promo_rejected"; refusal: PromoRefusal };

type CheckoutInput = {
  userId: string;
  /** Read by the caller, checked to be on sale. */
  product: Product;
  /** Normalized (uppercase) promo code, or null for none. */
  promoCode: string | null;
  now: Date;
};

function quote(
  input: CheckoutInput,
  promo: PromoCode | null,
  userRedemptions: number,
): PriceQuote {
  const { listPrice, discount: productDiscount, price } = getEffectivePrice(input.product, input.now);
  if (!input.promoCode) {
    return { ok: true, price: { listPrice, productDiscount, promoCode: null, promoDiscount: 0, amount: price } };
  }

  const evaluation = evaluatePromoCode(promo, {
    productCode: input.product.code,
    price,
    now: input.now,
    userRedemptions,
  });
  if (!evaluation.ok) return evaluation;
  return {
    ok: true,
    price: {
      listPrice,
      productDiscount,
      promoCode: input.promoCode,
      promoDiscount: evaluation.discount,
      amount: price - evaluation.discount,
    },
  };
}

/**
 * The price an order would have now, for the checkout preview. Not binding: placeOrder checks the
 * code again inside its transaction, where limits are enforced.
 */
export async function quoteOrder(input: CheckoutInput): Promise<PriceQuote> {
  if (!input.promoCode) return quote(input, null, 0);
  const promo = await getPromoCode(input.promoCode);
  const userRedemptions =
    promo?.perUserLimit != null ? await countUserRedemptions(input.promoCode, input.userId, promo.perUserLimit) : 0;
  return quote(input, promo, userRedemptions);
}

/**
 * Creates a pending order priced now. With a promo code, the code is read, checked and redeemed
 * in the same transaction that creates the order, so concurrent orders cannot exceed its total or
 * per-user limits; a redemption counts from order creation, paid or not. Each attempt draws a new
 * order code and gives up after MAX_ORDER_CODE_ATTEMPTS taken codes.
 */
export async function placeOrder(input: CheckoutInput): Promise<PlaceOrderResult> {
  for (let attempt = 0; attempt < MAX_ORDER_CODE_ATTEMPTS; attempt++) {
    const orderCode = generateOrderCode();

    const result = await getAdminDb().runTransaction(
      async (tx): Promise<PlaceOrderResult | { outcome: "code_taken" }> => {
        // All reads come before any write, as Firestore transactions require
        if (await getOrderByCodeInTransaction(tx, orderCode)) return { outcome: "code_taken" };
        const promo = input.promoCode ? await getPromoCodeInTransaction(tx, input.promoCode) : null;
        const userRedemptions =
          input.promoCode && promo?.perUserLimit != null
            ? await countUserRedemptionsInTransaction(tx, input.promoCode, input.userId, promo.perUserLimit)
            : 0;

        const priced = quote(input, promo, userRedemptions);
        if (!priced.ok) return { outcome: "promo_rejected", refusal: priced };

        createOrderInTransaction(tx, {
          orderCode,
          userId: input.userId,
          productCode: input.product.code,
          productName: input.product.name,
          ...priced.price,
        });
        if (priced.price.promoCode) {
          recordRedemptionInTransaction(tx, priced.price.promoCode, {
            orderCode,
            userId: input.userId,
            discount: priced.price.promoDiscount,
          });
        }
        return { outcome: "created", orderCode, price: priced.price };
      },
    );

    if (result.outcome !== "code_taken") return result;
  }
  throw new Error(`Could not find a free order code after ${MAX_ORDER_CODE_ATTEMPTS} attempts`);
}
