import { formatVnd } from "@/lib/format";
import { MIN_ORDER_AMOUNT } from "@/lib/pricing";

import type { ProductFormValues } from "./actions";

export const PRICE_HINT = `Từ ${formatVnd(MIN_ORDER_AMOUNT)}. Có thể gõ 199000 hoặc 199.000.`;

export const EMPTY_PRODUCT_VALUES: ProductFormValues = {
  code: "",
  name: "",
  description: "",
  price: "",
  sortOrder: "0",
  active: true,
};

export function toFormValues(product: {
  code: string;
  name: string;
  description: string;
  price: number;
  sortOrder: number;
  active: boolean;
}): ProductFormValues {
  return {
    code: product.code,
    name: product.name,
    description: product.description,
    price: String(product.price),
    sortOrder: String(product.sortOrder),
    active: product.active,
  };
}
