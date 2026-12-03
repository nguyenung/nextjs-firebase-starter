"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import { useImperativeHandle, useRef, useState, useTransition, type ReactNode, type Ref } from "react";

import { Button } from "@/components/Button";
import type { MediaItem } from "@/lib/media/types";

import { listMediaAction } from "../media/_lib/actions";
import { ImageUploader } from "./ImageUploader";

export type MediaLibraryDialogHandle = { open: () => void; close: () => void };

type Props = {
  ref: Ref<MediaLibraryDialogHandle>;
  title: string;
  description?: ReactNode;
  /** Shown checked in the grid. */
  isSelected?: (id: string) => boolean;
  /** Greyed out and not clickable, e.g. when a selection is full. */
  isDisabled?: (id: string) => boolean;
  /** A click on an image of the grid. */
  onPick: (image: MediaItem) => void;
  /** An image uploaded from the dialog; it is also added to the top of the grid. */
  onUploaded: (image: MediaItem) => void;
};

/**
 * The media library in a modal: a grid of images (newest first, loaded page by page) and an
 * upload button. What a pick or an upload means is up to the caller: the product form toggles a
 * selection, the page editor inserts one image.
 */
export function MediaLibraryDialog({
  ref,
  title,
  description,
  isSelected = () => false,
  isDisabled = () => false,
  onPick,
  onUploaded,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [library, setLibrary] = useState<MediaItem[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, startLoading] = useTransition();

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

  useImperativeHandle(ref, () => ({
    open() {
      dialogRef.current?.showModal();
      // Reloaded on every open, so images uploaded elsewhere show up
      load(null);
    },
    close() {
      dialogRef.current?.close();
    },
  }));

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      className="m-auto max-h-[calc(100%-2rem)] w-[min(48rem,calc(100%-2rem))] rounded-lg border border-foreground/15 bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {description && <p className="mt-1 text-sm text-foreground/70">{description}</p>}
        </div>
        <ImageUploader
          onUploaded={(image) => {
            setLibrary((current) => [image, ...(current ?? [])]);
            onUploaded(image);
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
            const selected = isSelected(image.id);
            return (
              <li key={image.id}>
                <button
                  type="button"
                  onClick={() => onPick(image)}
                  disabled={!selected && isDisabled(image.id)}
                  aria-pressed={selected}
                  aria-label={image.alt || "Ảnh chưa có mô tả"}
                  className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 bg-foreground/5 disabled:opacity-40 ${
                    selected ? "border-foreground" : "border-transparent hover:border-foreground/30"
                  }`}
                >
                  <Image src={image.url} alt="" fill sizes="120px" className="object-cover" />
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
  );
}
