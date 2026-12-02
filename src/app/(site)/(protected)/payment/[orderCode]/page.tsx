import { redirect } from "next/navigation";

import { Container } from "@/components/Container";
import { ORDER_STATUS } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { formatVnd } from "@/lib/format";
import { getOwnOrder, isPaid, successPath } from "@/lib/orders";
import { buildSepayQrUrl } from "@/lib/payments/sepay/qr";

import { CopyButton } from "./_components/CopyButton";
import { OrderStatusListener } from "./_components/OrderStatusListener";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function PaymentPage({ params }: PageProps<"/payment/[orderCode]">) {
  const { orderCode } = await params;
  const order = await getOwnOrder(orderCode);
  if (isPaid(order.status)) redirect(successPath(orderCode));

  const env = getServerEnv();
  const bank =
    env.SEPAY_BANK_CODE && env.SEPAY_BANK_ACCOUNT_NUMBER && env.SEPAY_BANK_ACCOUNT_NAME
      ? { code: env.SEPAY_BANK_CODE, accountNumber: env.SEPAY_BANK_ACCOUNT_NUMBER, accountName: env.SEPAY_BANK_ACCOUNT_NAME }
      : null;
  const remaining = order.amount - order.paidAmount;

  return (
    <Container className="max-w-md py-16">
      <h1 className="text-2xl font-semibold">Thanh toán đơn {orderCode}</h1>
      <p className="mt-2 text-sm text-foreground/70">
        {order.productName ?? order.productCode}: {formatVnd(order.amount)}
        {order.listPrice !== undefined && (order.productDiscount || order.promoDiscount) ? (
          <span className="ml-1">
            (giá gốc <s>{formatVnd(order.listPrice)}</s>
            {order.productDiscount ? `, giảm ${formatVnd(order.productDiscount)}` : ""}
            {order.promoCode && order.promoDiscount ? `, mã ${order.promoCode} −${formatVnd(order.promoDiscount)}` : ""})
          </span>
        ) : null}
      </p>

      {order.status === ORDER_STATUS.PARTIAL && (
        <p role="status" className="mt-4 rounded-md bg-amber-500/10 p-3 text-sm">
          Đã nhận {formatVnd(order.paidAmount)} / {formatVnd(order.amount)}. Vui lòng chuyển thêm{" "}
          {formatVnd(remaining)}.
        </p>
      )}

      {bank ? (
        <div className="mt-6 rounded-lg border border-foreground/15 p-6">
          <p className="text-sm text-foreground/70">Quét mã bằng ứng dụng ngân hàng, hoặc chuyển khoản theo thông tin:</p>
          {/* Third-party QR image generated per order; nothing to gain from Next image optimization */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={buildSepayQrUrl({
              bankCode: bank.code,
              accountNumber: bank.accountNumber,
              amount: remaining,
              description: orderCode,
            })}
            alt={`Mã QR chuyển khoản ${formatVnd(remaining)} cho đơn ${orderCode}`}
            width={300}
            height={300}
            className="mx-auto mt-4 size-64"
          />

          <dl className="mt-6 divide-y divide-foreground/10 text-sm">
            <Row label="Ngân hàng" value={bank.code} />
            <Row label="Chủ tài khoản" value={bank.accountName} />
            <Row label="Số tài khoản" value={bank.accountNumber} copy />
            <Row label="Số tiền" value={formatVnd(remaining)} copyValue={String(remaining)} />
            <Row label="Nội dung" value={orderCode} copy />
          </dl>
          <p className="mt-4 text-xs text-foreground/70">
            Ghi đúng nội dung <strong>{orderCode}</strong> để đơn được xác nhận tự động.
          </p>
        </div>
      ) : (
        <p role="alert" className="mt-6 rounded-md bg-red-500/10 p-4 text-sm">
          Chưa cấu hình tài khoản nhận tiền (SEPAY_BANK_*). Vui lòng liên hệ quản trị viên.
        </p>
      )}

      <OrderStatusListener orderCode={orderCode} paidAmount={order.paidAmount} successPath={successPath(orderCode)} />
    </Container>
  );
}

function Row({ label, value, copy, copyValue }: { label: string; value: string; copy?: boolean; copyValue?: string }) {
  const toCopy = copyValue ?? (copy ? value : null);
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-foreground/70">{label}</dt>
      <dd className="flex items-center gap-1 font-medium">
        {value}
        {toCopy && <CopyButton value={toCopy} label={label} />}
      </dd>
    </div>
  );
}
