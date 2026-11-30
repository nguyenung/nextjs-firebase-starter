"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ORDER_STATUS } from "@/lib/db/types";
import { getClientDb } from "@/lib/firebase/client";

/** The only order fields this listener reads (client SDK types stay separate from the server's). */
type OrderSnapshot = {
  status?: string;
  paidAmount?: number;
};

type Props = {
  orderCode: string;
  /** Amount the server rendered the page with, to notice a new partial payment. */
  paidAmount: number;
  successPath: string;
};

/**
 * Watches the order in realtime (security rules allow its owner to read it). When the order is
 * paid it opens the success page; after a partial payment it re-renders the page, so the QR asks
 * for the remaining amount.
 */
export function OrderStatusListener({ orderCode, paidAmount, successPath }: Props) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    return onSnapshot(
      doc(getClientDb(), "orders", orderCode),
      (snapshot) => {
        const order = snapshot.data() as OrderSnapshot | undefined;
        if (order?.status === ORDER_STATUS.PAID || order?.status === ORDER_STATUS.OVERPAID) {
          router.replace(successPath);
        } else if (order?.paidAmount !== undefined && order.paidAmount !== paidAmount) {
          router.refresh();
        }
      },
      (error) => {
        console.error("[payment] Order listener failed:", error);
        setFailed(true);
      },
    );
  }, [orderCode, paidAmount, successPath, router]);

  if (failed) {
    return (
      <p role="alert" className="mt-6 text-sm text-red-600">
        Không theo dõi được trạng thái đơn. Sau khi chuyển khoản, hãy tải lại trang để kiểm tra.
      </p>
    );
  }

  return (
    <p role="status" className="mt-6 text-center text-sm text-foreground/70">
      Đang chờ thanh toán. Trang sẽ tự chuyển khi nhận được tiền.
    </p>
  );
}
