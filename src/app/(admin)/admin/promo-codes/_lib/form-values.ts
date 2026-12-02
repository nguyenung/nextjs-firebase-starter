import type { PromoCode } from "@/lib/db/promo-code-repository";
import { DISCOUNT_TYPE } from "@/lib/db/types";

import { toVietnamDateTimeInput } from "../../_lib/vietnam-time";
import type { PromoCodeFormValues } from "./actions";

export const EMPTY_PROMO_CODE_VALUES: PromoCodeFormValues = {
  code: "",
  type: DISCOUNT_TYPE.PERCENT,
  value: "",
  maxDiscount: "",
  minOrderAmount: "",
  productCodes: [],
  startsAt: "",
  endsAt: "",
  maxRedemptions: "",
  perUserLimit: "",
  active: true,
};

const optional = (value: number | null) => (value === null ? "" : String(value));

/** A stored code as the form shows it: plain strings, dates in Vietnam time. */
export function toFormValues(promo: PromoCode): PromoCodeFormValues {
  return {
    code: promo.code,
    type: promo.type,
    value: String(promo.value),
    maxDiscount: optional(promo.maxDiscount),
    minOrderAmount: optional(promo.minOrderAmount),
    productCodes: promo.productCodes ?? [],
    startsAt: promo.startsAt ? toVietnamDateTimeInput(promo.startsAt.toDate()) : "",
    endsAt: promo.endsAt ? toVietnamDateTimeInput(promo.endsAt.toDate()) : "",
    maxRedemptions: optional(promo.maxRedemptions),
    perUserLimit: optional(promo.perUserLimit),
    active: promo.active,
  };
}
