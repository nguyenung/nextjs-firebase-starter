/**
 * Products a visitor can buy. Prices live only here and are read on the server when an order is
 * created; the client sends just the product code. Replace with your own products.
 */
export type Product = {
  code: string;
  name: string;
  description: string;
  /** VND, positive integer. */
  price: number;
};

export const PRODUCTS: readonly Product[] = [
  {
    code: "basic",
    name: "Gói cơ bản",
    description: "Gói mẫu để thử luồng thanh toán.",
    price: 199_000,
  },
  {
    code: "pro",
    name: "Gói nâng cao",
    description: "Gói mẫu thứ hai, giá cao hơn.",
    price: 499_000,
  },
];

export function getProductByCode(code: string): Product | null {
  return PRODUCTS.find((product) => product.code === code) ?? null;
}
