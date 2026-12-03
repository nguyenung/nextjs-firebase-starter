"use server";

import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { formatBytes } from "@/lib/format";
import {
  confirmImageUpload,
  MAX_IMAGE_BYTES,
  requestImageUpload,
  UPLOAD_ERROR,
  type UploadError,
} from "@/lib/media/upload";
import { getStorageProvider } from "@/lib/storage";
import type { UploadTarget } from "@/lib/storage/provider";

/** An uploaded image as the browser needs it: plain values, the URL already built. */
export type MediaItem = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  alt: string;
};

export type UploadRequestResult =
  | { ok: true; id: string; target: UploadTarget }
  | { ok: false; message: string };

export type UploadConfirmResult = { ok: true; media: MediaItem } | { ok: false; message: string };

const UPLOAD_ERROR_MESSAGES: Record<UploadError, string> = {
  [UPLOAD_ERROR.TYPE]: "Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.",
  [UPLOAD_ERROR.SIZE]: `Ảnh tối đa ${formatBytes(MAX_IMAGE_BYTES)}.`,
  [UPLOAD_ERROR.NOT_UPLOADED]: "Chưa thấy ảnh trên kho lưu trữ. Vui lòng tải lên lại.",
  [UPLOAD_ERROR.MISMATCH]: "Ảnh tải lên không khớp với ảnh đã chọn. Vui lòng thử lại.",
  [UPLOAD_ERROR.ALREADY_CONFIRMED]: "Ảnh này đã được lưu.",
  [UPLOAD_ERROR.INVALID_ID]: "Yêu cầu tải lên không hợp lệ.",
};

const STORAGE_OFF = "Chưa cấu hình kho lưu trữ ảnh (STORAGE_* trong env), nên chưa tải ảnh lên được.";
const FAILED = "Không tải ảnh lên được. Vui lòng thử lại.";

const requestSchema = z.object({ contentType: z.string().max(100), size: z.number() });

/**
 * Step 1 of an upload (admins only): returns a short-lived signed URL the browser PUTs the file to,
 * straight to the bucket, so the file never passes through this server.
 */
export async function requestImageUploadAction(input: { contentType: string; size: number }): Promise<UploadRequestResult> {
  await requireAdmin();
  const storage = getStorageProvider();
  if (!storage) return { ok: false, message: STORAGE_OFF };

  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: UPLOAD_ERROR_MESSAGES[UPLOAD_ERROR.TYPE] };

  try {
    const result = await requestImageUpload(storage, parsed.data);
    if (!result.ok) return { ok: false, message: UPLOAD_ERROR_MESSAGES[result.error] };
    return { ok: true, id: result.id, target: result.target };
  } catch (error) {
    console.error("[admin/media] Upload request failed:", error);
    return { ok: false, message: FAILED };
  }
}

const confirmSchema = z.object({
  id: z.string().max(64),
  contentType: z.string().max(100),
  size: z.number(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  alt: z.string().max(1000),
});

/** Step 3 (admins only): checks the uploaded object and records it in the media library. */
export async function confirmImageUploadAction(input: z.input<typeof confirmSchema>): Promise<UploadConfirmResult> {
  const admin = await requireAdmin();
  const storage = getStorageProvider();
  if (!storage) return { ok: false, message: STORAGE_OFF };

  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: UPLOAD_ERROR_MESSAGES[UPLOAD_ERROR.INVALID_ID] };

  try {
    const result = await confirmImageUpload(storage, { ...parsed.data, createdBy: admin.id });
    if (!result.ok) return { ok: false, message: UPLOAD_ERROR_MESSAGES[result.error] };
    const { id, key, width, height, alt } = result.media;
    return { ok: true, media: { id, url: storage.publicUrl(key), width, height, alt } };
  } catch (error) {
    console.error("[admin/media] Upload confirmation failed:", error);
    return { ok: false, message: FAILED };
  }
}
