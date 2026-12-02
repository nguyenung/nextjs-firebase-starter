import { formatVnd } from "@/lib/format";
import { PROMO_REJECTION, type PromoRefusal, type PromoRejection } from "@/lib/pricing";

/** What the customer reads when a code does not apply. */
const MESSAGES: Record<PromoRejection, string> = {
  [PROMO_REJECTION.NOT_FOUND]: "Mã khuyến mãi không tồn tại.",
  [PROMO_REJECTION.INACTIVE]: "Mã khuyến mãi không còn hiệu lực.",
  [PROMO_REJECTION.NOT_STARTED]: "Mã khuyến mãi chưa đến thời gian áp dụng.",
  [PROMO_REJECTION.EXPIRED]: "Mã khuyến mãi đã hết hạn.",
  [PROMO_REJECTION.EXHAUSTED]: "Mã khuyến mãi đã hết lượt sử dụng.",
  [PROMO_REJECTION.USER_LIMIT]: "Bạn đã dùng hết số lần được phép cho mã này.",
  [PROMO_REJECTION.PRODUCT]: "Mã khuyến mãi không áp dụng cho gói này.",
  [PROMO_REJECTION.MIN_ORDER]: "Đơn hàng chưa đạt giá trị tối thiểu để dùng mã này.",
  // The internal minimum amount is not the customer's concern
  [PROMO_REJECTION.BELOW_MINIMUM]: "Mã khuyến mãi không áp dụng được cho đơn này.",
};

/** The message for a refusal, naming the code's minimum order value when it has one. */
export function promoRejectionMessage({ reason, minOrderAmount }: PromoRefusal): string {
  if (reason === PROMO_REJECTION.MIN_ORDER && minOrderAmount) {
    return `Đơn hàng chưa đạt giá trị tối thiểu (${formatVnd(minOrderAmount)}) để dùng mã này.`;
  }
  return MESSAGES[reason];
}
