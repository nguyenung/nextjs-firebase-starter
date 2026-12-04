"use client";

import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRef, useState, useTransition } from "react";

import { Button } from "@/components/Button";
import {
  BANNER_DESCRIPTION_MAX_LENGTH,
  BANNER_LINK_LABEL_MAX_LENGTH,
  BANNER_TITLE_MAX_LENGTH,
  MAX_BANNER_SLIDES,
} from "@/lib/db/types";
import type { MediaItem } from "@/lib/media/types";

import { MediaLibraryDialog, type MediaLibraryDialogHandle } from "../../../_components/MediaLibraryDialog";
import { saveHomeBannerAction } from "../_lib/actions";

/** A slide as the editor holds it; `image` is null when its media was deleted from the library. */
export type EditorSlide = {
  mediaId: string;
  image: MediaItem | null;
  title: string;
  description: string;
  linkUrl: string;
  linkLabel: string;
};

/** `key` only keeps React rows stable while slides move. */
type DraftSlide = EditorSlide & { key: number };

const inputClasses = "mt-1 w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm";
const labelClasses = "block text-xs font-medium text-foreground/70";

function SlideRow({
  slide,
  index,
  count,
  onChange,
  onChangeImage,
  onMove,
  onRemove,
}: {
  slide: DraftSlide;
  index: number;
  count: number;
  onChange: (patch: Partial<DraftSlide>) => void;
  onChangeImage: () => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
}) {
  const id = `slide-${slide.key}`;
  return (
    <li className="grid gap-4 rounded-md border border-foreground/15 p-3 md:grid-cols-[14rem_1fr]">
      <div>
        <div className="relative aspect-[21/9] overflow-hidden rounded bg-foreground/5">
          {slide.image ? (
            <Image src={slide.image.url} alt={slide.image.alt} fill sizes="224px" className="object-cover" />
          ) : (
            <p className="absolute inset-0 grid place-items-center p-2 text-center text-xs text-red-600">
              Ảnh đã bị xoá khỏi thư viện
            </p>
          )}
        </div>
        <div className="mt-2 flex items-center gap-1">
          <Button variant="secondary" size="sm" onClick={onChangeImage}>
            <ImagePlus className="size-4" aria-hidden />
            Đổi ảnh
          </Button>
          <Button variant="ghost" size="sm" aria-label={`Đưa slide ${index + 1} lên`} disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp className="size-4" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Đưa slide ${index + 1} xuống`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDown className="size-4" aria-hidden />
          </Button>
          <Button variant="ghost" size="sm" aria-label={`Xoá slide ${index + 1}`} onClick={onRemove}>
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-title`} className={labelClasses}>
            Tiêu đề (không bắt buộc)
          </label>
          <input
            id={`${id}-title`}
            value={slide.title}
            maxLength={BANNER_TITLE_MAX_LENGTH}
            onChange={(event) => onChange({ title: event.target.value })}
            className={inputClasses}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-description`} className={labelClasses}>
            Mô tả (không bắt buộc)
          </label>
          <textarea
            id={`${id}-description`}
            rows={2}
            value={slide.description}
            maxLength={BANNER_DESCRIPTION_MAX_LENGTH}
            onChange={(event) => onChange({ description: event.target.value })}
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor={`${id}-link`} className={labelClasses}>
            Link nút (không bắt buộc)
          </label>
          <input
            id={`${id}-link`}
            value={slide.linkUrl}
            onChange={(event) => onChange({ linkUrl: event.target.value })}
            placeholder="https://... hoặc /duong-dan"
            autoComplete="off"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor={`${id}-label`} className={labelClasses}>
            Chữ trên nút
          </label>
          <input
            id={`${id}-label`}
            value={slide.linkLabel}
            maxLength={BANNER_LINK_LABEL_MAX_LENGTH}
            onChange={(event) => onChange({ linkLabel: event.target.value })}
            placeholder="Xem thêm"
            className={inputClasses}
          />
        </div>
      </div>
    </li>
  );
}

/** The banner's slides, edited in place and saved together. */
export function BannerEditor({ initialEnabled, initialSlides }: { initialEnabled: boolean; initialSlides: EditorSlide[] }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  // Keys come from positions, not a global counter, so server and client render the same ids
  const [slides, setSlides] = useState<DraftSlide[]>(() => initialSlides.map((slide, key) => ({ ...slide, key })));
  const [result, setResult] = useState<{ ok: true } | { ok: false; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const dialogRef = useRef<MediaLibraryDialogHandle>(null);
  // The slide whose image is being changed; null when the dialog adds a slide
  const targetKey = useRef<number | null>(null);
  const isFull = slides.length >= MAX_BANNER_SLIDES;

  function update(change: (list: DraftSlide[]) => DraftSlide[]) {
    setSlides(change);
    setResult(null);
  }

  function pick(image: MediaItem) {
    const key = targetKey.current;
    update((list) =>
      key === null
        ? list.length >= MAX_BANNER_SLIDES
          ? list
          : [
              ...list,
              {
                key: Math.max(-1, ...list.map((slide) => slide.key)) + 1,
                mediaId: image.id,
                image,
                title: "",
                description: "",
                linkUrl: "",
                linkLabel: "",
              },
            ]
        : list.map((slide) => (slide.key === key ? { ...slide, mediaId: image.id, image } : slide)),
    );
    dialogRef.current?.close();
  }

  function openDialog(key: number | null) {
    targetKey.current = key;
    dialogRef.current?.open();
  }

  function save() {
    if (slides.some((slide) => !slide.image)) {
      setResult({ ok: false, message: "Có slide chưa có ảnh. Hãy đổi ảnh hoặc xoá slide đó." });
      return;
    }
    startTransition(async () => {
      try {
        setResult(
          await saveHomeBannerAction({
            enabled,
            slides: slides.map(({ mediaId, title, description, linkUrl, linkLabel }) => ({
              mediaId,
              title,
              description,
              linkUrl,
              linkLabel,
            })),
          }),
        );
      } catch {
        setResult({ ok: false, message: "Không lưu được banner. Vui lòng thử lại." });
      }
    });
  }

  return (
    <div className="mt-6 max-w-5xl space-y-4">
      <label className="flex gap-3 rounded-md border border-foreground/15 p-3">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => {
            setEnabled(event.target.checked);
            setResult(null);
          }}
          className="mt-1 size-4"
        />
        <span>
          <span className="block text-sm font-medium">Hiện banner trên trang chủ</span>
          <span className="block text-xs text-foreground/60">
            Tắt để ẩn toàn bộ banner mà vẫn giữ các slide; ảnh của slide vẫn không xoá được.
          </span>
        </span>
      </label>
      {slides.length === 0 ? (
        <p className="text-sm text-foreground/60">Chưa có slide nào.</p>
      ) : (
        <ol className="space-y-3">
          {slides.map((slide, index) => (
            <SlideRow
              key={slide.key}
              slide={slide}
              index={index}
              count={slides.length}
              onChange={(patch) => update((list) => list.map((entry) => (entry.key === slide.key ? { ...entry, ...patch } : entry)))}
              onChangeImage={() => openDialog(slide.key)}
              onMove={(offset) =>
                update((list) => {
                  const next = [...list];
                  [next[index], next[index + offset]] = [next[index + offset], next[index]];
                  return next;
                })
              }
              onRemove={() => update((list) => list.filter((entry) => entry.key !== slide.key))}
            />
          ))}
        </ol>
      )}

      <div>
        <Button variant="secondary" size="sm" disabled={isFull} onClick={() => openDialog(null)}>
          <Plus className="size-4" aria-hidden />
          Thêm slide
        </Button>
        {isFull && <p className="mt-1 text-xs text-foreground/60">Banner tối đa {MAX_BANNER_SLIDES} slide.</p>}
      </div>

      <MediaLibraryDialog
        ref={dialogRef}
        title="Chọn ảnh cho slide"
        description="Chọn một ảnh trong thư viện hoặc tải ảnh mới lên. Mô tả ảnh (alt) sửa ở trang Ảnh."
        onPick={pick}
        onUploaded={pick}
      />

      <div className="flex items-center gap-3 border-t border-foreground/10 pt-4">
        <Button onClick={save} disabled={isPending}>
          {isPending ? "Đang lưu..." : "Lưu banner"}
        </Button>
        {result?.ok && !isPending && (
          <p role="status" className="text-sm text-green-700 dark:text-green-400">
            Đã lưu.
          </p>
        )}
        {result && !result.ok && !isPending && (
          <p role="alert" className="text-sm text-red-600">
            {result.message}
          </p>
        )}
      </div>
    </div>
  );
}
