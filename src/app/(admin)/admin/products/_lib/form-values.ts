import type { Product } from "@/lib/db/product-repository";
import { formatVnd } from "@/lib/format";
import { MIN_ORDER_AMOUNT } from "@/lib/pricing";

import type { ProductFormValues } from "./actions";
import { toVietnamDateTimeInput } from "../../_lib/vietnam-time";

export const PRICE_HINT = `Từ ${formatVnd(MIN_ORDER_AMOUNT)}. Có thể gõ 199000 hoặc 199.000.`;

export const EMPTY_PRODUCT_VALUES: ProductFormValues = {
  code: "",
  name: "",
  description: "",
  price: "",
  sortOrder: "0",
  active: true,
  discountType: "",
  discountValue: "",
  discountStartsAt: "",
  discountEndsAt: "",
  imageIds: [],
};

/** A stored product as the form shows it: plain strings, dates in Vietnam time. */
export function toFormValues(product: Product): ProductFormValues {
  const discount = product.discount ?? null;
  return {
    code: product.code,
    name: product.name,
    description: product.description,
    price: String(product.price),
    sortOrder: String(product.sortOrder),
    active: product.active,
    discountType: discount?.type ?? "",
    discountValue: discount ? String(discount.value) : "",
    discountStartsAt: discount?.startsAt ? toVietnamDateTimeInput(discount.startsAt.toDate()) : "",
    discountEndsAt: discount?.endsAt ? toVietnamDateTimeInput(discount.endsAt.toDate()) : "",
    imageIds: product.imageIds ?? [],
  };
}
