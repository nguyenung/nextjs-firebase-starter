/** A signed request the browser sends to upload one file straight to the bucket. */
export type UploadTarget = {
  url: string;
  method: "PUT";
  /** Headers the browser must send unchanged: they are part of the signature. */
  headers: Record<string, string>;
  expiresAt: Date;
};

export type StoredObject = {
  contentType: string | null;
  size: number;
};

/**
 * Contract for file storage adapters (one S3-compatible adapter today: Cloudflare R2, AWS S3,
 * MinIO...). The database stores object keys, never full URLs, so switching provider or public
 * domain is an env change.
 */
export interface StorageProvider {
  /**
   * A short-lived URL that lets the browser PUT exactly this object: the content type and size
   * are signed, so a different file is refused by the bucket.
   */
  createUploadUrl(input: {
    key: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds: number;
  }): Promise<UploadTarget>;
  /** The object's type and size, or null when it does not exist. */
  headObject(key: string): Promise<StoredObject | null>;
  /** Deletes the object; deleting a missing object succeeds. */
  deleteObject(key: string): Promise<void>;
  /** Where the public can fetch the object. */
  publicUrl(key: string): string;
}
