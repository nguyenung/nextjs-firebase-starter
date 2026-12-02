"use client";

import { useId, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/Button";

type Props = {
  /** The button that opens the dialog. */
  children: ReactNode;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** "danger" makes the confirm button red, for actions that take something away. */
  tone?: "default" | "danger";
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
};

/**
 * A submit button that asks first. Place it inside a <form>: it opens a modal dialog, and only the
 * dialog's confirm button submits the form (it is still inside the form). Uses the native <dialog>
 * element, so focus is trapped and Esc cancels without extra code.
 */
export function ConfirmSubmitButton({
  children,
  title,
  description,
  confirmLabel,
  cancelLabel = "Huỷ",
  tone = "default",
  variant = "secondary",
  size = "sm",
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { pending } = useFormStatus();

  return (
    <>
      <Button variant={variant} size={size} disabled={pending} onClick={() => dialogRef.current?.showModal()}>
        {children}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-lg border border-foreground/15 bg-background p-6 text-left text-foreground shadow-xl backdrop:bg-black/40"
      >
        <h2 id={titleId} className="text-base font-semibold">
          {title}
        </h2>
        {description && <div className="mt-2 text-sm text-foreground/70">{description}</div>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => dialogRef.current?.close()}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            variant={tone === "danger" ? "danger" : "primary"}
            size="sm"
            disabled={pending}
            onClick={() => dialogRef.current?.close()}
          >
            {confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
