"use client";

import { CircleAlert, CircleCheck, LoaderCircle, Upload } from "lucide-react";
import { useId, useRef, useState } from "react";

import { formatBytes } from "@/lib/format";
import { IMAGE_TYPES, isImageType, MAX_IMAGE_BYTES } from "@/lib/media/image-types";
import type { MediaItem } from "@/lib/media/types";

import { confirmImageUploadAction, requestImageUploadAction } from "../media/_lib/actions";

type Row = {
  key: number;
  name: string;
  /** 0–100 while the file is sent to the bucket. */
  progress: number;
  status: "uploading" | "done" | "error";
  message?: string;
};

type Props = {
  /** Called once per image that is uploaded and saved in the library. */
  onUploaded: (item: MediaItem) => void;
};

const ACCEPT = Object.keys(IMAGE_TYPES).join(",");

/** Width and height as the browser decodes the image; null when it cannot (e.g. no AVIF support). */
async function measure(file: File): Promise<{ width: number | null; height: number | null }> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return { width: null, height: null };
  }
}

/** PUTs the file to the signed URL; XMLHttpRequest because fetch cannot report upload progress. */
function put(
  target: { url: string; headers: Record<string, string> },
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", target.url);
    for (const [name, value] of Object.entries(target.headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`HTTP ${xhr.status}`)));
    // A CORS refusal also lands here: the browser hides the reason from the page
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(file);
  });
}

/**
 * Picks image files and uploads each straight to the bucket: the server signs a URL, the browser
 * sends the file there, then the server checks it and adds it to the media library.
 */
export function ImageUploader({ onUploaded }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  const [rows, setRows] = useState<Row[]>([]);
  const busy = rows.some((row) => row.status === "uploading");

  const update = (key: number, patch: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  async function upload(file: File, key: number) {
    const fail = (message: string) => update(key, { status: "error", message });
    if (!isImageType(file.type)) return fail("Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.");
    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) return fail(`Ảnh tối đa ${formatBytes(MAX_IMAGE_BYTES)}.`);

    try {
      const { width, height } = await measure(file);
      const request = await requestImageUploadAction({ contentType: file.type, size: file.size });
      if (!request.ok) return fail(request.message);

      try {
        await put(request.target, file, (progress) => update(key, { progress }));
      } catch {
        return fail("Không gửi được ảnh lên kho lưu trữ (mạng, hoặc CORS của bucket chưa cho phép trang này).");
      }

      const confirmed = await confirmImageUploadAction({
        id: request.id,
        contentType: file.type,
        size: file.size,
        width,
        height,
        alt: "",
      });
      if (!confirmed.ok) return fail(confirmed.message);
      update(key, { status: "done", progress: 100 });
      onUploaded(confirmed.media);
    } catch {
      fail("Không tải ảnh lên được. Vui lòng thử lại.");
    }
  }

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const queued = Array.from(files, (file) => ({ file, key: nextKey.current++ }));
    setRows((current) => [
      // Finished rows from an earlier batch are cleared; failures stay until the next batch
      ...current.filter((row) => row.status === "uploading"),
      ...queued.map(({ file, key }) => ({ key, name: file.name, progress: 0, status: "uploading" as const })),
    ]);
    if (inputRef.current) inputRef.current.value = "";
    // One at a time: keeps progress readable and the server actions in order
    for (const { file, key } of queued) await upload(file, key);
  }

  return (
    <div>
      <label
        htmlFor={inputId}
        className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-foreground/20 px-3 text-sm font-medium hover:bg-foreground/5 has-disabled:pointer-events-none has-disabled:opacity-50"
      >
        <Upload className="size-4" aria-hidden />
        Tải ảnh lên
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={ACCEPT}
          multiple
          disabled={busy}
          className="sr-only"
          onChange={(event) => void onFiles(event.target.files)}
        />
      </label>
      <p className="mt-1 text-xs text-foreground/60">JPEG, PNG, WebP hoặc AVIF, tối đa {formatBytes(MAX_IMAGE_BYTES)} mỗi ảnh.</p>

      {rows.length > 0 && (
        <ul className="mt-3 space-y-2" aria-live="polite">
          {rows.map((row) => (
            <li key={row.key} className="text-sm">
              <div className="flex items-center gap-2">
                {row.status === "uploading" && <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden />}
                {row.status === "done" && <CircleCheck className="size-4 shrink-0 text-green-600" aria-hidden />}
                {row.status === "error" && <CircleAlert className="size-4 shrink-0 text-red-600" aria-hidden />}
                <span className="min-w-0 truncate">{row.name}</span>
                {row.status === "uploading" && <span className="text-xs text-foreground/60">{row.progress}%</span>}
                {row.status === "done" && <span className="text-xs text-foreground/60">Đã lưu</span>}
              </div>
              {row.status === "uploading" && (
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-foreground/10">
                  <div className="h-full bg-foreground transition-[width]" style={{ width: `${row.progress}%` }} />
                </div>
              )}
              {row.status === "error" && <p className="mt-0.5 text-xs text-red-600">{row.message}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
