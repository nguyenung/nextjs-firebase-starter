"use client";

import { useActionState } from "react";

import { Button } from "@/components/Button";

import type { NoteFormState } from "../_lib/actions";

type Props = {
  orderCode: string;
  action: (previous: NoteFormState, formData: FormData) => Promise<NoteFormState>;
  submitLabel: string;
  placeholder: string;
};

/** A note textarea posting to `action`; the field clears after a successful save. */
export function NoteForm({ orderCode, action, submitLabel, placeholder }: Props) {
  const [state, formAction, isPending] = useActionState(action, { status: "idle" });

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="orderCode" value={orderCode} />
      <textarea
        name="text"
        required
        maxLength={2000}
        rows={3}
        placeholder={placeholder}
        className="w-full rounded-md border border-foreground/20 bg-background p-2 text-sm"
      />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Đang lưu..." : submitLabel}
        </Button>
        {state.status === "error" && !isPending && (
          <p role="alert" className="text-sm text-red-600">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
