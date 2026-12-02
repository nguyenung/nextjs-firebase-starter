import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";

import { buttonClasses } from "@/components/Button";
import { Container } from "@/components/Container";
import { OrderStatusBadge } from "@/components/OrderStatusBadge";
import { ORDER_STATUS, type OrderDocument } from "@/lib/db/types";
import { formatDateTime, formatVnd } from "@/lib/format";
import { getOverpayment, getOwnOrder, paymentPath } from "@/lib/orders";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function OrderDetailPage({ params }: PageProps<"/account/orders/[orderCode]">) {
  const { orderCode } = await params;
  const order = await getOwnOrder(orderCode);
  const remaining = Math.max(order.amount - order.paidAmount, 0);

  return (
    <Container className="max-w-2xl py-16">
      <Link href="/account" className="inline-flex items-center gap-1 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Tài khoản
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Đơn {orderCode}</h1>

      <section className="mt-6 rounded-lg border border-foreground/15 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Trạng thái thanh toán</h2>
          <OrderStatusBadge status={order.status} />
        </div>
        <PaymentSummary order={order} remaining={remaining} />
      </section>

      <section className="mt-6 rounded-lg border border-foreground/15 p-6">
        <h2 className="font-semibold">Thông tin đơn</h2>
        <dl className="mt-4 divide-y divide-foreground/10 text-sm">
          <Row label="Mã đơn" value={orderCode} />
          <Row label="Gói" value={order.productName ?? order.productCode} />
          {order.listPrice !== undefined && (order.productDiscount || order.promoDiscount) ? (
            <>
              <Row label="Giá gốc" value={formatVnd(order.listPrice)} />
              {order.productDiscount ? (
                <Row label="Giảm giá" value={`−${formatVnd(order.productDiscount)}`} />
              ) : null}
              {order.promoCode && order.promoDiscount ? (
                <Row label={`Mã ${order.promoCode}`} value={`−${formatVnd(order.promoDiscount)}`} />
              ) : null}
              <Row label="Phải trả" value={formatVnd(order.amount)} />
            </>
          ) : (
            <Row label="Giá" value={formatVnd(order.amount)} />
          )}
          <Row label="Đã thanh toán" value={formatVnd(order.paidAmount)} />
          {remaining > 0 && <Row label="Còn thiếu" value={formatVnd(remaining)} />}
          <Row label="Ngày tạo" value={formatDateTime(order.createdAt.toDate())} />
          {order.paidAt && <Row label="Ngày thanh toán đủ" value={formatDateTime(order.paidAt.toDate())} />}
        </dl>
      </section>
    </Container>
  );
}

/** One sentence that says what the status means for the user, plus the next step if any. */
function PaymentSummary({ order, remaining }: { order: OrderDocument; remaining: number }) {
  const payButton = (label: string) => (
    <Link href={paymentPath(order.orderCode)} className={`${buttonClasses()} mt-4`}>
      {label}
      <ArrowRight className="size-4" aria-hidden />
    </Link>
  );

  switch (order.status) {
    case ORDER_STATUS.PENDING:
      return (
        <>
          <p className="mt-3 text-sm text-foreground/70">
            Chưa nhận được thanh toán. Cần chuyển {formatVnd(order.amount)} để hoàn tất đơn.
          </p>
          {payButton("Thanh toán")}
        </>
      );
    case ORDER_STATUS.PARTIAL:
      return (
        <>
          <p className="mt-3 text-sm text-foreground/70">
            Đã nhận {formatVnd(order.paidAmount)} / {formatVnd(order.amount)}. Còn thiếu {formatVnd(remaining)}.
          </p>
          {payButton("Thanh toán tiếp")}
        </>
      );
    case ORDER_STATUS.PAID:
      return <p className="mt-3 text-sm text-foreground/70">Đơn đã được thanh toán đủ.</p>;
    case ORDER_STATUS.OVERPAID: {
      const overpayment = getOverpayment(order);
      return (
        <p className="mt-3 text-sm text-foreground/70">
          Đơn đã được thanh toán đủ.
          {overpayment &&
            (overpayment.refundable
              ? ` Bạn đã chuyển dư ${formatVnd(overpayment.amount)}, chúng tôi sẽ liên hệ để hoàn lại.`
              : ` Bạn đã chuyển dư ${formatVnd(overpayment.amount)}.`)}
        </p>
      );
    }
  }
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-foreground/70">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
