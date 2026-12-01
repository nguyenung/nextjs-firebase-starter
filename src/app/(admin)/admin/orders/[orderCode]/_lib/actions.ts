"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { addOrderNote, addOrderNoteInTransaction } from "@/lib/db/order-note-repository";
import { getOrderByCode, getOrderByCodeInTransaction, markOrderHandledInTransaction } from "@/lib/db/order-repository";
import { ORDER_NOTE_KIND } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

export type NoteFormState = { status: "idle" } | { status: "saved" } | { status: "error"; message: string };

const MAX_NOTE_LENGTH = 2000;

const noteSchema = z.object({
  // A document id: rejects anything that would point elsewhere, e.g. a `/`
  orderCode: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  text: z.string().trim().min(1).max(MAX_NOTE_LENGTH),
});

function parseNoteForm(formData: FormData) {
  return noteSchema.safeParse({ orderCode: formData.get("orderCode"), text: formData.get("text") });
}

const INVALID: NoteFormState = {
  status: "error",
  message: `Ghi chú không được để trống và tối đa ${MAX_NOTE_LENGTH} ký tự.`,
};
const NOT_FOUND: NoteFormState = { status: "error", message: "Không tìm thấy đơn hàng." };
const FAILED: NoteFormState = { status: "error", message: "Không lưu được. Vui lòng thử lại." };

/** Adds an admin note to any order. */
export async function addNote(_previous: NoteFormState, formData: FormData): Promise<NoteFormState> {
  const admin = await requireAdmin();
  const parsed = parseNoteForm(formData);
  if (!parsed.success) return INVALID;
  const { orderCode, text } = parsed.data;

  try {
    if (!(await getOrderByCode(orderCode))) return NOT_FOUND;
    await addOrderNote(orderCode, { kind: ORDER_NOTE_KIND.NOTE, text, authorId: admin.id, authorEmail: admin.email });
  } catch (error) {
    console.error("[admin/orders] Adding a note failed:", error);
    return FAILED;
  }
  refresh();
  return { status: "saved" };
}

/**
 * Marks an order that needed attention as handled, with a required note saying how. The flag and
 * the note change together, and a payment arriving at the same time cannot be overwritten.
 */
export async function markHandled(_previous: NoteFormState, formData: FormData): Promise<NoteFormState> {
  const admin = await requireAdmin();
  const parsed = parseNoteForm(formData);
  if (!parsed.success) return INVALID;
  const { orderCode, text } = parsed.data;

  try {
    const result = await getAdminDb().runTransaction(async (tx) => {
      const order = await getOrderByCodeInTransaction(tx, orderCode);
      if (!order) return NOT_FOUND;
      if (!order.needsAttention) return { status: "error", message: "Đơn này không cần xử lý." } as const;

      markOrderHandledInTransaction(tx, orderCode);
      addOrderNoteInTransaction(tx, orderCode, {
        kind: ORDER_NOTE_KIND.RESOLUTION,
        text,
        authorId: admin.id,
        authorEmail: admin.email,
      });
      return null;
    });
    if (result) return result;
  } catch (error) {
    console.error("[admin/orders] Marking handled failed:", error);
    return FAILED;
  }
  refresh();
  return { status: "saved" };
}
