"use client";

import Image from "next/image";
import { useActionState, useEffect, useRef, useState } from "react";

import { Button } from "@/components/Button";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { MAX_ALT_LENGTH } from "@/lib/media/image-types";

import { deleteMediaAction, updateMediaAltAction, type MediaEditState } from "../_lib/actions";

export type MediaCardItem = {
  id: string;
  url: string;
  alt: string;
  /** e.g. "1200 × 800 · 245 KB · WEBP". */
  details: string;
  createdAt: string;
  /** Products and pages showing this image ("Gói Pro", "Trang Giới thiệu"); it cannot be deleted while any does. */
  usedBy: string[];
};

const IDLE: MediaEditState = { status: "idle" };

/** One image of the library: its details, alt text editing and delete. */
export function MediaCard({ item }: { item: MediaCardItem }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Controlled, so a rejected save keeps the typed text (React resets uncontrolled fields after an action)
  const [alt, setAlt] = useState(item.alt);
  const [altState, saveAlt, savingAlt] = useActionState(updateMediaAltAction, IDLE);
  const [deleteState, deleteImage] = useActionState(deleteMediaAction, IDLE);

  // The dialog stays open on an error, so the admin can fix the text
  useEffect(() => {
    if (altState.status === "saved") dialogRef.current?.close();
  }, [altState]);

  return (
    <li className="flex flex-col overflow-hidden rounded-lg border border-foreground/15">
      <div className="relative aspect-square bg-foreground/5">
        <Image src={item.url} alt={item.alt} fill sizes="(min-width: 1024px) 240px, 50vw" className="object-contain" />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3 text-xs">
        <p className={item.alt ? "line-clamp-2 text-sm" : "text-sm text-foreground/50 italic"}>
          {item.alt || "Chưa có mô tả"}
        </p>
        <p className="text-foreground/60">{item.details}</p>
        <p className="text-foreground/60">Tải lên {item.createdAt}</p>
        <p className={item.usedBy.length > 0 ? "font-medium" : "text-foreground/60"}>
          {item.usedBy.length > 0 ? `Dùng ở: ${item.usedBy.join(", ")}` : "Chưa dùng"}
        </p>

        <div className="mt-auto flex gap-2 pt-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setAlt(item.alt);
              dialogRef.current?.showModal();
            }}
          >
            Sửa mô tả
          </Button>
          <form action={deleteImage}>
            <input type="hidden" name="id" value={item.id} />
            {item.usedBy.length > 0 ? (
              <Button variant="ghost" size="sm" disabled title="Bỏ ảnh khỏi các gói và trang đang dùng trước khi xoá">
                Xoá
              </Button>
            ) : (
              <ConfirmSubmitButton
                variant="ghost"
                title="Xoá ảnh này?"
                description="Ảnh bị xoá khỏi thư viện và kho lưu trữ, không khôi phục được."
                confirmLabel="Xoá ảnh"
                tone="danger"
              >
                Xoá
              </ConfirmSubmitButton>
            )}
          </form>
        </div>
        {deleteState.status === "error" && (
          <p role="alert" className="text-red-600">
            {deleteState.message}
          </p>
        )}
      </div>

      <dialog
        ref={dialogRef}
        aria-label="Sửa mô tả ảnh"
        className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-lg border border-foreground/15 bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40"
      >
        <form action={saveAlt}>
          <input type="hidden" name="id" value={item.id} />
          <label htmlFor={`alt-${item.id}`} className="block text-base font-semibold">
            Mô tả ảnh (alt)
          </label>
          <p className="mt-1 text-sm text-foreground/70">
            Cho trình đọc màn hình và khi ảnh không tải được. Bỏ trống thì trang web dùng tên gói.
          </p>
          <textarea
            id={`alt-${item.id}`}
            name="alt"
            rows={3}
            maxLength={MAX_ALT_LENGTH}
            value={alt}
            onChange={(event) => setAlt(event.target.value)}
            className="mt-3 w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm"
          />
          {altState.status === "error" && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {altState.message}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => dialogRef.current?.close()}>
              Huỷ
            </Button>
            <Button type="submit" size="sm" disabled={savingAlt}>
              {savingAlt ? "Đang lưu..." : "Lưu"}
            </Button>
          </div>
        </form>
      </dialog>
    </li>
  );
}
