"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { attachTransactionToOrder, ignoreTransaction } from "@/lib/payments/reconcile";

export type ResolveFormState = { status: "idle" } | { status: "saved" } | { status: "error"; message: string };

const MAX_NOTE_LENGTH = 2000;

// SePay ids are numeric; anything else could point at another document
const sepayId = z.string().regex(/^\d{1,20}$/);
const note = z.string().trim().max(MAX_NOTE_LENGTH);

const attachSchema = z.object({
  sepayId,
  // Typed by an admin: tolerate spaces and lowercase, like codes in a bank memo
  orderCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{1,64}$/),
  note: note.transform((value) => value || null),
});

const ignoreSchema = z.object({ sepayId, note: note.min(1) });

const NOT_RESOLVABLE: Record<"transaction_not_found" | "not_unmatched", ResolveFormState> = {
  transaction_not_found: { status: "error", message: "Không tìm thấy giao dịch." },
  not_unmatched: { status: "error", message: "Giao dịch này đã được xử lý." },
};
const FAILED: ResolveFormState = { status: "error", message: "Không lưu được. Vui lòng thử lại." };

/** Applies an unmatched transfer to the order code an admin typed. */
export async function attachToOrder(_previous: ResolveFormState, formData: FormData): Promise<ResolveFormState> {
  const admin = await requireAdmin();
  const parsed = attachSchema.safeParse({
    sepayId: formData.get("sepayId"),
    orderCode: formData.get("orderCode"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { status: "error", message: "Mã đơn không hợp lệ, hoặc ghi chú quá dài." };

  try {
    const result = await attachTransactionToOrder({ ...parsed.data, admin: { id: admin.id, email: admin.email } });
    if (result.outcome === "order_not_found") {
      return { status: "error", message: `Không tìm thấy đơn ${parsed.data.orderCode}.` };
    }
    if (result.outcome !== "attached") return NOT_RESOLVABLE[result.outcome];
  } catch (error) {
    console.error("[admin/transactions] Attaching failed:", error);
    return FAILED;
  }
  refresh();
  return { status: "saved" };
}

/** Settles an unmatched transfer that belongs to no order; a note saying why is required. */
export async function ignore(_previous: ResolveFormState, formData: FormData): Promise<ResolveFormState> {
  const admin = await requireAdmin();
  const parsed = ignoreSchema.safeParse({ sepayId: formData.get("sepayId"), note: formData.get("note") });
  if (!parsed.success) {
    return { status: "error", message: `Cần ghi lý do bỏ qua (tối đa ${MAX_NOTE_LENGTH} ký tự).` };
  }

  try {
    const result = await ignoreTransaction({ ...parsed.data, admin: { id: admin.id, email: admin.email } });
    if (result.outcome !== "ignored") return NOT_RESOLVABLE[result.outcome];
  } catch (error) {
    console.error("[admin/transactions] Ignoring failed:", error);
    return FAILED;
  }
  refresh();
  return { status: "saved" };
}
