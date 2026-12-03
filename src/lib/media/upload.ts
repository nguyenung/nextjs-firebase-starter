import "server-only";

import { createMedia, getMedia, isValidMediaId, newMediaId, type Media } from "@/lib/db/media-repository";
import type { StorageProvider, UploadTarget } from "@/lib/storage/provider";

/** Image types admins may upload, with the extension used in the object key. */
export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
} as const;

export type ImageType = keyof typeof IMAGE_TYPES;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Long enough to upload 5 MB on a slow connection, short enough that a leaked URL soon stops working. */
export const UPLOAD_URL_TTL_SECONDS = 5 * 60;
/** Upper bound on dimensions the browser reports; anything larger is not a real web image. */
export const MAX_IMAGE_DIMENSION = 20_000;

export function isImageType(value: string): value is ImageType {
  return Object.hasOwn(IMAGE_TYPES, value);
}

/** Where an upload is stored: derived from the id and type, never taken from the client. */
export function mediaKey(id: string, contentType: ImageType): string {
  return `media/${id}.${IMAGE_TYPES[contentType]}`;
}

export const UPLOAD_ERROR = {
  /** Not one of IMAGE_TYPES. */
  TYPE: "type",
  /** Empty, or over MAX_IMAGE_BYTES. */
  SIZE: "size",
  /** Confirmed, but the bucket has no such object (upload failed or never happened). */
  NOT_UPLOADED: "not_uploaded",
  /** The object in the bucket is not the file that was announced. */
  MISMATCH: "mismatch",
  /** This upload already has its media document. */
  ALREADY_CONFIRMED: "already_confirmed",
  INVALID_ID: "invalid_id",
} as const;

export type UploadError = (typeof UPLOAD_ERROR)[keyof typeof UPLOAD_ERROR];

export type UploadRequest =
  | { ok: true; id: string; key: string; target: UploadTarget }
  | { ok: false; error: UploadError };

/**
 * Step 1 of an upload: checks the announced file and returns a short-lived URL the browser PUTs it
 * to (step 2), straight to the bucket. Nothing is written to the database yet.
 */
export async function requestImageUpload(
  storage: StorageProvider,
  file: { contentType: string; size: number },
): Promise<UploadRequest> {
  if (!isImageType(file.contentType)) return { ok: false, error: UPLOAD_ERROR.TYPE };
  if (!Number.isInteger(file.size) || file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: UPLOAD_ERROR.SIZE };
  }

  const id = newMediaId();
  const key = mediaKey(id, file.contentType);
  const target = await storage.createUploadUrl({
    key,
    contentType: file.contentType,
    contentLength: file.size,
    expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
  });
  return { ok: true, id, key, target };
}

export type UploadConfirmation = { ok: true; media: Media } | { ok: false; error: UploadError };

/**
 * Step 3: checks that the bucket holds the announced file, then records it in `media`. The key is
 * rebuilt from the id and type, so a caller cannot register someone else's object. A file that
 * is not what was announced is deleted.
 */
export async function confirmImageUpload(
  storage: StorageProvider,
  upload: {
    id: string;
    contentType: string;
    size: number;
    width: number | null;
    height: number | null;
    alt: string;
    createdBy: string;
  },
): Promise<UploadConfirmation> {
  if (!isValidMediaId(upload.id)) return { ok: false, error: UPLOAD_ERROR.INVALID_ID };
  if (!isImageType(upload.contentType)) return { ok: false, error: UPLOAD_ERROR.TYPE };

  const key = mediaKey(upload.id, upload.contentType);
  const stored = await storage.headObject(key);
  if (!stored) return { ok: false, error: UPLOAD_ERROR.NOT_UPLOADED };
  if (stored.contentType !== upload.contentType || stored.size !== upload.size || stored.size > MAX_IMAGE_BYTES) {
    await storage.deleteObject(key);
    return { ok: false, error: UPLOAD_ERROR.MISMATCH };
  }

  const result = await createMedia(upload.id, {
    key,
    contentType: upload.contentType,
    size: stored.size,
    width: validDimension(upload.width),
    height: validDimension(upload.height),
    alt: upload.alt.trim().slice(0, 300),
    createdBy: upload.createdBy,
  });
  if (result === "already_exists") return { ok: false, error: UPLOAD_ERROR.ALREADY_CONFIRMED };

  const media = await getMedia(upload.id);
  if (!media) throw new Error(`Media ${upload.id} missing right after it was created`);
  return { ok: true, media };
}

function validDimension(value: number | null): number | null {
  return value !== null && Number.isInteger(value) && value > 0 && value <= MAX_IMAGE_DIMENSION ? value : null;
}
