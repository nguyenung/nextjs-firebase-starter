"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { isValidMediaId, listMedia, updateMediaAlt } from "@/lib/db/media-repository";
import { formatBytes } from "@/lib/format";
import { deleteUnusedMedia } from "@/lib/media/delete";
import { MAX_ALT_LENGTH } from "@/lib/media/image-types";
import { toMediaItem } from "@/lib/media/images";
import type { MediaItem } from "@/lib/media/types";
import {
  confirmImageUpload,
  MAX_IMAGE_BYTES,
  requestImageUpload,
  UPLOAD_ERROR,
  type UploadError,
} from "@/lib/media/upload";
import { PRODUCTS_CACHE_TAG } from "@/lib/products";
import { getStorageProvider } from "@/lib/storage";
import type { UploadTarget } from "@/lib/storage/provider";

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

const STORAGE_OFF = "Chưa cấu hình kho lưu trữ ảnh (STORAGE_* trong env).";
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
    return { ok: true, media: toMediaItem(result.media, storage) };
  } catch (error) {
    console.error("[admin/media] Upload confirmation failed:", error);
    return { ok: false, message: FAILED };
  }
}

/** Images per page of the picker in the product form. */
const PICKER_PAGE_SIZE = 24;

export type MediaPageResult = { items: MediaItem[]; nextCursor: string | null };

/** A page of the library, newest first, for the image picker (admins only). */
export async function listMediaAction(input: { after: string | null }): Promise<MediaPageResult> {
  await requireAdmin();
  const storage = getStorageProvider();
  if (!storage) return { items: [], nextCursor: null };

  const after = typeof input?.after === "string" && isValidMediaId(input.after) ? input.after : null;
  const page = await listMedia({ limit: PICKER_PAGE_SIZE, after });
  return { items: page.items.map((media) => toMediaItem(media, storage)), nextCursor: page.nextCursor };
}

export type MediaEditState = { status: "idle" } | { status: "saved" } | { status: "error"; message: string };

const altSchema = z.object({
  id: z.string().refine(isValidMediaId, "Ảnh không hợp lệ."),
  alt: z.string().trim().max(MAX_ALT_LENGTH, `Mô tả tối đa ${MAX_ALT_LENGTH} ký tự.`),
});

/** Saves the alt text of an image (admins only). */
export async function updateMediaAltAction(_previous: MediaEditState, formData: FormData): Promise<MediaEditState> {
  await requireAdmin();

  const parsed = altSchema.safeParse({ id: formData.get("id"), alt: formData.get("alt") ?? "" });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };

  try {
    if ((await updateMediaAlt(parsed.data.id, parsed.data.alt)) === "not_found") {
      return { status: "error", message: "Không tìm thấy ảnh." };
    }
  } catch (error) {
    console.error("[admin/media] Alt update failed:", error);
    return { status: "error", message: "Không lưu được mô tả. Vui lòng thử lại." };
  }

  // Product images on the home page carry this alt text
  updateTag(PRODUCTS_CACHE_TAG);
  refresh();
  return { status: "saved" };
}

/** Deletes an image no product uses, file included (admins only). */
export async function deleteMediaAction(_previous: MediaEditState, formData: FormData): Promise<MediaEditState> {
  await requireAdmin();
  const storage = getStorageProvider();
  if (!storage) return { status: "error", message: STORAGE_OFF };

  const id = formData.get("id");
  if (typeof id !== "string" || !isValidMediaId(id)) return { status: "error", message: "Không tìm thấy ảnh." };

  try {
    const result = await deleteUnusedMedia(storage, id);
    if (!result.ok) {
      return {
        status: "error",
        message:
          result.reason === "in_use"
            ? `Ảnh đang được dùng ở gói ${result.productNames.join(", ")}. Bỏ ảnh khỏi gói trước khi xoá.`
            : "Không tìm thấy ảnh.",
      };
    }
  } catch (error) {
    console.error("[admin/media] Delete failed:", error);
    return { status: "error", message: "Không xoá được ảnh. Vui lòng thử lại." };
  }

  refresh();
  return { status: "saved" };
}
