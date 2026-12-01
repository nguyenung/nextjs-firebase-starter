"use client";

import { useActionState } from "react";

import { Button } from "@/components/Button";

import { attachToOrder, ignore, type ResolveFormState } from "../_lib/actions";

const IDLE: ResolveFormState = { status: "idle" };
const FIELD_CLASS = "w-full rounded-md border border-foreground/20 bg-background p-2 text-sm";

function ErrorMessage({ state, isPending }: { state: ResolveFormState; isPending: boolean }) {
  if (state.status !== "error" || isPending) return null;
  return (
    <p role="alert" className="text-sm text-red-600">
      {state.message}
    </p>
  );
}

/** The two ways to settle an unmatched transfer: apply it to an order, or ignore it with a reason. */
export function ResolveForms({ sepayId, suggestedOrderCode }: { sepayId: string; suggestedOrderCode: string | null }) {
  const [attachState, attachAction, isAttaching] = useActionState(attachToOrder, IDLE);
  const [ignoreState, ignoreAction, isIgnoring] = useActionState(ignore, IDLE);
  const isBusy = isAttaching || isIgnoring;

  return (
    <div className="mt-6 grid gap-6 md:grid-cols-2">
      <form action={attachAction} className="space-y-3 rounded-lg border border-foreground/15 p-5">
        <h2 className="font-semibold">Gắn vào đơn</h2>
        <p className="text-sm text-foreground/70">
          Áp số tiền vào đơn như khi webhook tự khớp: cập nhật trạng thái đơn và gửi thông báo theo cài đặt.
        </p>
        <input type="hidden" name="sepayId" value={sepayId} />
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Mã đơn</span>
          <input
            name="orderCode"
            required
            defaultValue={suggestedOrderCode ?? ""}
            placeholder="DH12345678"
            className={FIELD_CLASS}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Ghi chú (không bắt buộc)</span>
          <textarea name="note" rows={2} maxLength={2000} className={FIELD_CLASS} />
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" disabled={isBusy}>
            {isAttaching ? "Đang gắn..." : "Gắn vào đơn"}
          </Button>
          <ErrorMessage state={attachState} isPending={isAttaching} />
        </div>
      </form>

      <form action={ignoreAction} className="space-y-3 rounded-lg border border-foreground/15 p-5">
        <h2 className="font-semibold">Bỏ qua</h2>
        <p className="text-sm text-foreground/70">
          Giao dịch không thuộc đơn nào, ví dụ khách chuyển nhầm và đã được hoàn tiền. Không đơn nào bị thay đổi.
        </p>
        <input type="hidden" name="sepayId" value={sepayId} />
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Lý do</span>
          <textarea name="note" required rows={2} maxLength={2000} className={FIELD_CLASS} />
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" variant="secondary" disabled={isBusy}>
            {isIgnoring ? "Đang lưu..." : "Bỏ qua giao dịch"}
          </Button>
          <ErrorMessage state={ignoreState} isPending={isIgnoring} />
        </div>
      </form>
    </div>
  );
}
