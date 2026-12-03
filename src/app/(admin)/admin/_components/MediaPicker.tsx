"use client";

import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState, useTransition, type Dispatch, type SetStateAction } from "react";

import { Button } from "@/components/Button";
import type { MediaItem } from "@/lib/media/types";

import { listMediaAction } from "../media/_lib/actions";
import { ImageUploader } from "./ImageUploader";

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [library, setLibrary] = useState<MediaItem[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, startLoading] = useTransition();
  const selectedIds = new Set(value.map((image) => image.id));
  const full = value.length >= max;

  function load(after: string | null) {
    setLoadError(false);
    startLoading(async () => {
      try {
        const page = await listMediaAction({ after });
        setLibrary((current) => (after && current ? [...current, ...page.items] : page.items));
        setNextCursor(page.nextCursor);
      } catch {
        setLoadError(true);
      }
    });
  }

  function open() {
    dialogRef.current?.showModal();
    // Reloaded on every open, so images uploaded elsewhere show up
    load(null);
  }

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
        <Button variant="secondary" size="sm" className="mt-3" onClick={open}>
          Chọn ảnh
        </Button>
      ) : (
        <p className="mt-2 text-xs text-foreground/60">
          Chưa cấu hình kho lưu trữ ảnh (<code>STORAGE_*</code>), nên chưa chọn được ảnh.
        </p>
      )}

      <dialog
        ref={dialogRef}
        aria-label="Chọn ảnh"
        className="m-auto max-h-[calc(100%-2rem)] w-[min(48rem,calc(100%-2rem))] rounded-lg border border-foreground/15 bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Chọn ảnh</h2>
            <p className="mt-1 text-sm text-foreground/70">
              Đã chọn {value.length}/{max}. Ảnh chọn trước hiện trước; đổi thứ tự sau khi đóng.
            </p>
          </div>
          <ImageUploader
            onUploaded={(image) => {
              setLibrary((current) => [image, ...(current ?? [])]);
              // A fresh upload is what the admin wants on this product, while there is room
              add(image);
            }}
          />
        </div>

        {loadError && <p className="mt-4 text-sm text-red-600">Không tải được thư viện ảnh. Vui lòng thử lại.</p>}
        {library === null || (loading && library.length === 0) ? (
          <p className="mt-4 text-sm text-foreground/60">Đang tải...</p>
        ) : library.length === 0 ? (
          <p className="mt-4 text-sm text-foreground/60">Thư viện chưa có ảnh. Tải ảnh lên để bắt đầu.</p>
        ) : (
          <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {library.map((image) => {
              const selected = selectedIds.has(image.id);
              return (
                <li key={image.id}>
                  <button
                    type="button"
                    onClick={() => toggle(image)}
                    disabled={!selected && full}
                    aria-pressed={selected}
                    className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 bg-foreground/5 disabled:opacity-40 ${
                      selected ? "border-foreground" : "border-transparent hover:border-foreground/30"
                    }`}
                  >
                    <Image src={image.url} alt={image.alt} fill sizes="120px" className="object-cover" />
                    {selected && (
                      <span className="absolute top-1 right-1 rounded-full bg-foreground p-0.5 text-background">
                        <Check className="size-3" aria-hidden />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-6 flex justify-between gap-2">
          {nextCursor ? (
            <Button variant="secondary" size="sm" disabled={loading} onClick={() => load(nextCursor)}>
              {loading ? "Đang tải..." : "Xem thêm"}
            </Button>
          ) : (
            <span />
          )}
          <Button size="sm" onClick={() => dialogRef.current?.close()}>
            Xong
          </Button>
        </div>
      </dialog>
    </div>
  );
}
