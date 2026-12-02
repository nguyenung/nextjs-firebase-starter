"use client";

import { LoaderCircle, X } from "lucide-react";
import { useActionState, useEffect } from "react";

import { Button } from "@/components/Button";
import { formatVnd } from "@/lib/format";

import { createCheckoutOrder, previewPromoCode, type CheckoutState, type PromoState } from "../_lib/actions";
import { CheckoutButton } from "./CheckoutButton";

type Props = {
  productCode: string;
  /** The price without a code, computed on the server when the page rendered. */
  listPrice: number;
  productDiscount: number;
  amount: number;
  /** The code from `?promo=`, already checked on the server. */
  initialPromo: PromoState;
};

const PROMO_PARAM = "promo";

/**
 * Promo code box and the checkout button. Prices shown here are previews; the server prices the
 * order again when it is placed, so nothing typed or shown in the browser sets the amount.
 */
export function CheckoutForm({ productCode, listPrice, productDiscount, amount, initialPromo }: Props) {
  const [promo, applyPromo, isApplying] = useActionState<PromoState, FormData>(previewPromoCode, initialPromo);
  const [checkout, placeOrder] = useActionState<CheckoutState, FormData>(createCheckoutOrder, { status: "idle" });

  const applied = promo.status === "applied" ? promo : null;
  const price = applied?.price ?? { listPrice, productDiscount, promoCode: null, promoDiscount: 0, amount };

  // Keep the applied code in the URL, so a reload (or a shared link) applies it again
  const appliedCode = applied?.code ?? null;
  useEffect(() => {
    const url = new URL(window.location.href);
    if (appliedCode) url.searchParams.set(PROMO_PARAM, appliedCode);
    else url.searchParams.delete(PROMO_PARAM);
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [appliedCode]);

  return (
    <div className="mt-6 space-y-4">
      <div className="space-y-2">
        <p id="promo-label" className="text-sm font-medium">
          Mã khuyến mãi
        </p>
        {/* Both states are one 40px row, so switching between them does not shift the page */}
        {applied ? (
          <form action={applyPromo} className="flex h-10 items-center gap-2">
            <input type="hidden" name="productCode" value={productCode} />
            {/* Submitting an empty code removes the applied one */}
            <input type="hidden" name="promoCode" value="" />
            <span
              role="status"
              aria-labelledby="promo-label"
              className="inline-flex items-center gap-2 rounded-full bg-green-600/15 px-3 py-1 text-sm font-medium text-green-700 dark:text-green-400"
            >
              {applied.code}
              <span className="font-normal">−{formatVnd(applied.price.promoDiscount)}</span>
            </span>
            <Button type="submit" variant="ghost" size="sm" disabled={isApplying} aria-label={`Huỷ mã ${applied.code}`}>
              <X className="size-4" aria-hidden />
              Huỷ
            </Button>
          </form>
        ) : (
          <form action={applyPromo}>
            <input type="hidden" name="productCode" value={productCode} />
            <div className="flex h-10 gap-2">
              <input
                name="promoCode"
                aria-labelledby="promo-label"
                maxLength={32}
                autoComplete="off"
                // A refused code stays in the box, so the customer can fix a typo
                defaultValue={promo.status === "error" ? promo.code : ""}
                className="h-10 min-w-0 flex-1 rounded-md border border-foreground/20 bg-background px-3 text-sm uppercase"
              />
              {/* Same width while checking: the label stays in place (invisible) under the spinner */}
              <Button type="submit" variant="secondary" disabled={isApplying} aria-busy={isApplying} className="relative">
                <span className={isApplying ? "invisible" : undefined}>Áp dụng</span>
                {isApplying && (
                  <>
                    <LoaderCircle className="absolute size-4 animate-spin" aria-hidden />
                    <span className="sr-only">Đang kiểm tra</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
        {/*
          One line is always reserved for the message, and the last message stays while the next
          check runs, so nothing below moves when a message appears, changes or goes away.
        */}
        <p role="alert" className="min-h-5 text-sm text-red-600">
          {promo.status === "error" ? promo.message : null}
        </p>
      </div>

      <dl className="divide-y divide-foreground/10 rounded-md border border-foreground/15 text-sm">
        {(price.productDiscount > 0 || price.promoDiscount > 0) && (
          <Line label="Giá gốc" value={formatVnd(price.listPrice)} />
        )}
        {price.productDiscount > 0 && <Line label="Giảm giá gói" value={`−${formatVnd(price.productDiscount)}`} />}
        {price.promoCode && <Line label={`Mã ${price.promoCode}`} value={`−${formatVnd(price.promoDiscount)}`} />}
        <Line label="Thanh toán" value={formatVnd(price.amount)} strong />
      </dl>

      <form action={placeOrder}>
        <input type="hidden" name="productCode" value={productCode} />
        <input type="hidden" name="promoCode" value={applied?.code ?? ""} />
        <CheckoutButton />
        {checkout.status === "error" && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {checkout.message}
          </p>
        )}
      </form>
    </div>
  );
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 px-3 py-2">
      <dt className="text-foreground/70">{label}</dt>
      <dd className={strong ? "font-semibold" : undefined}>{value}</dd>
    </div>
  );
}
