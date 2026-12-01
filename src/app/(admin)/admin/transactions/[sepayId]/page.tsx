import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { requireAdmin } from "@/lib/auth/guards";
import { getPaymentTransaction } from "@/lib/db/payment-transaction-repository";
import { PAYMENT_TRANSACTION_STATUS } from "@/lib/db/types";
import { formatDateTime, formatVnd } from "@/lib/format";
import { adminOrderPath } from "@/lib/orders";

import { TransactionStatusBadge } from "../../_components/TransactionStatusBadge";
import { ResolveForms } from "./_components/ResolveForms";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function AdminTransactionPage({ params }: PageProps<"/admin/transactions/[sepayId]">) {
  await requireAdmin();
  const { sepayId } = await params;
  // SePay ids are numeric; anything else cannot exist and must not reach a document path
  if (!/^\d{1,20}$/.test(sepayId)) notFound();
  const transfer = await getPaymentTransaction(sepayId);
  if (!transfer) notFound();

  const { resolution } = transfer;
  const isMatched = transfer.status === PAYMENT_TRANSACTION_STATUS.MATCHED;

  return (
    <section className="w-full max-w-4xl px-6 py-8">
      <Link
        href="/admin/transactions"
        className="inline-flex items-center gap-1 text-sm text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Giao dịch
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Giao dịch #{sepayId}</h1>
        <TransactionStatusBadge status={transfer.status} />
      </div>

      <dl className="mt-6 divide-y divide-foreground/10 rounded-lg border border-foreground/15 px-5 text-sm">
        <Row label="Số tiền" value={formatVnd(transfer.amount)} />
        <Row label="Nội dung chuyển khoản" value={<span className="break-all">{transfer.content || "-"}</span>} />
        <Row label="Mã SePay tách được" value={transfer.code ?? "-"} />
        <Row
          label={isMatched ? "Đơn" : "Mã đơn trong nội dung"}
          value={
            isMatched && transfer.orderCode ? (
              <Link href={adminOrderPath(transfer.orderCode)} className="text-blue-600 underline dark:text-blue-400">
                {transfer.orderCode}
              </Link>
            ) : (
              (transfer.orderCode ?? "Không có")
            )
          }
        />
        <Row label="Thời gian (ngân hàng)" value={formatDateTime(transfer.transactionDate.toDate())} />
        <Row label="Nhận lúc" value={formatDateTime(transfer.createdAt.toDate())} />
        <Row label="Ngân hàng" value={transfer.gateway ?? "-"} />
        <Row label="Tài khoản nhận" value={transfer.accountNumber ?? "-"} />
        <Row label="Mã tham chiếu" value={transfer.referenceCode ?? "-"} />
      </dl>

      {resolution && (
        <div className="mt-6 rounded-lg border border-foreground/15 p-5 text-sm">
          <h2 className="font-semibold">{isMatched ? "Đã gắn thủ công" : "Đã bỏ qua"}</h2>
          <p className="mt-1 text-foreground/70">
            Bởi {resolution.byEmail ?? resolution.byId}, lúc {formatDateTime(resolution.at.toDate())}
          </p>
          {resolution.note && <p className="mt-2 whitespace-pre-wrap">{resolution.note}</p>}
        </div>
      )}

      {transfer.status === PAYMENT_TRANSACTION_STATUS.UNMATCHED && (
        <ResolveForms sepayId={sepayId} suggestedOrderCode={transfer.orderCode} />
      )}
    </section>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-foreground/70">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
