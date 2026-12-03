/** Image types admins may upload, with the extension used in the object key. Safe for the client. */
export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
} as const;

export type ImageType = keyof typeof IMAGE_TYPES;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function isImageType(value: string): value is ImageType {
  return Object.hasOwn(IMAGE_TYPES, value);
}

/** Longest alt text kept for an image. */
export const MAX_ALT_LENGTH = 300;

// Firestore auto ids: 20 letters and digits
const MEDIA_ID_PATTERN = /^[A-Za-z0-9]{20}$/;

/** Whether a string can be a `media` id (format only; it may not exist). */
export function isMediaIdFormat(id: string): boolean {
  return MEDIA_ID_PATTERN.test(id);
}
