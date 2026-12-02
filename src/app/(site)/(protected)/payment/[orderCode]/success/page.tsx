import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { buttonClasses } from "@/components/Button";
import { Container } from "@/components/Container";
import { ORDER_STATUS } from "@/lib/db/types";
import { formatVnd } from "@/lib/format";
import { getOverpayment, getOwnOrder, isPaid, orderDetailPath, paymentPath } from "@/lib/orders";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function PaymentSuccessPage({ params }: PageProps<"/payment/[orderCode]/success">) {
  const { orderCode } = await params;
  const order = await getOwnOrder(orderCode);
  const overpayment = order.status === ORDER_STATUS.OVERPAID ? getOverpayment(order) : null;
  // The order's status decides, so the page cannot be reached before the payment arrives
  if (!isPaid(order.status)) redirect(paymentPath(orderCode));


  return (
    <Container className="max-w-md py-16 text-center">
      <CircleCheck className="mx-auto size-12 text-green-600" aria-hidden />
      <h1 className="mt-4 text-2xl font-semibold">Thanh toán thành công</h1>
      <p className="mt-2 text-foreground/70">
        Đơn {orderCode} ({order.productName ?? order.productCode}) đã nhận {formatVnd(order.paidAmount)}.
      </p>

      {overpayment?.refundable && (
        <p className="mt-4 rounded-md bg-amber-500/10 p-3 text-sm">
          Bạn đã chuyển dư {formatVnd(overpayment.amount)}. Chúng tôi sẽ liên hệ để hoàn lại.
        </p>
      )}
      {overpayment && !overpayment.refundable && (
        <p className="mt-2 text-sm text-foreground/60">Bạn đã chuyển dư {formatVnd(overpayment.amount)}.</p>
      )}

      <Link href={orderDetailPath(orderCode)} className={`${buttonClasses()} mt-8`}>
        Xem đơn hàng
      </Link>
    </Container>
  );
}
