const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

/** Formats an integer amount in VND, e.g. 500000 → "500.000 ₫". */
export function formatVnd(amount: number): string {
  return vndFormatter.format(amount);
}
