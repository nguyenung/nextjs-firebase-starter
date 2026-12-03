"use client";

import { ArrowLeft, ArrowRight, X } from "lucide-react";
import Image from "next/image";
import { useRef, type Dispatch, type SetStateAction } from "react";

import { Button } from "@/components/Button";
import type { MediaItem } from "@/lib/media/types";

import { MediaLibraryDialog, type MediaLibraryDialogHandle } from "./MediaLibraryDialog";

type Props = {
  /** Form field name; one hidden input per chosen image, in order. */
  name: string;
  value: MediaItem[];
  /** A state setter: uploads finish one after another, so updates build on the latest selection. */
  onChange: Dispatch<SetStateAction<MediaItem[]>>;
  max: number;
  /**
   * False when storage is not configured: nothing to pick from or upload to, and no field is
   * submitted (the form then keeps the stored ids itself).
   */
  enabled: boolean;
};

/**
 * Chooses images from the media library, or uploads new ones, and orders them; the first is the
 * cover. Selection lives in the parent, so it survives the form being remounted after a save.
 */
export function MediaPicker({ name, value, onChange, max, enabled }: Props) {
  const dialogRef = useRef<MediaLibraryDialogHandle>(null);
  const selectedIds = new Set(value.map((image) => image.id));
  const full = value.length >= max;

  function toggle(image: MediaItem) {
    onChange((current) => {
      if (current.some((item) => item.id === image.id)) return current.filter((item) => item.id !== image.id);
      return current.length < max ? [...current, image] : current;
    });
  }

  function add(image: MediaItem) {
    onChange((current) =>
      current.length < max && !current.some((item) => item.id === image.id) ? [...current, image] : current,
    );
  }

  function move(index: number, by: -1 | 1) {
    onChange((current) => {
      const next = [...current];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  }

  return (
    <div>
      {enabled && value.map((image) => <input key={image.id} type="hidden" name={name} value={image.id} />)}

      {value.length > 0 ? (
        <ol className="flex flex-wrap gap-3">
          {value.map((image, index) => (
            <li key={image.id} className="w-28">
              <div className="relative aspect-square overflow-hidden rounded-md border border-foreground/15 bg-foreground/5">
                <Image src={image.url} alt={image.alt} fill sizes="112px" className="object-cover" />
                {index === 0 && (
                  <span className="absolute top-1 left-1 rounded bg-foreground px-1.5 py-0.5 text-[10px] font-medium text-background">
                    Ảnh đại diện
                  </span>
                )}
              </div>
              <div className="mt-1 flex justify-between">
                <button
                  type="button"
                  className="rounded p-1 hover:bg-foreground/5 disabled:opacity-30"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  aria-label="Đưa lên trước"
                >
                  <ArrowLeft className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className="rounded p-1 text-red-600 hover:bg-foreground/5"
                  onClick={() => toggle(image)}
                  aria-label="Bỏ ảnh"
                >
                  <X className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className="rounded p-1 hover:bg-foreground/5 disabled:opacity-30"
                  disabled={index === value.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label="Đưa ra sau"
                >
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-foreground/60">Chưa có ảnh.</p>
      )}

      {enabled ? (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => dialogRef.current?.open()}>
          Chọn ảnh
        </Button>
      ) : (
        <p className="mt-2 text-xs text-foreground/60">
          Chưa cấu hình kho lưu trữ ảnh (<code>STORAGE_*</code>), nên chưa chọn được ảnh.
        </p>
      )}

      <MediaLibraryDialog
        ref={dialogRef}
        title="Chọn ảnh"
        description={`Đã chọn ${value.length}/${max}. Ảnh chọn trước hiện trước; đổi thứ tự sau khi đóng.`}
        isSelected={(id) => selectedIds.has(id)}
        isDisabled={() => full}
        onPick={toggle}
        // A fresh upload is what the admin wants on this product, while there is room
        onUploaded={add}
      />
    </div>
  );
}
