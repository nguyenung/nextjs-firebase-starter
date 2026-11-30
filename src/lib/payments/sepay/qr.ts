import "server-only";

const SEPAY_QR_BASE_URL = "https://qr.sepay.vn/img";

export type SepayQrParams = {
  /** Bank name as SePay's QR service knows it, e.g. `MBBank`. */
  bankCode: string;
  accountNumber: string;
  /** VND to pre-fill in the banking app. */
  amount: number;
  /** Transfer memo; the order code, so the webhook can match the payment. */
  description: string;
};

/** URL of a VietQR image from SePay that banking apps scan to pre-fill the transfer. */
export function buildSepayQrUrl({ bankCode, accountNumber, amount, description }: SepayQrParams): string {
  const params = new URLSearchParams({
    acc: accountNumber,
    bank: bankCode,
    amount: String(amount),
    des: description,
    template: "compact",
  });
  return `${SEPAY_QR_BASE_URL}?${params}`;
}
