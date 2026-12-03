import "server-only";

import {
  DeleteObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import type { StorageProvider, StoredObject, UploadTarget } from "@/lib/storage/provider";

export type S3StorageConfig = {
  /** e.g. `https://<account-id>.r2.cloudflarestorage.com` for R2. */
  endpoint: string;
  /** `auto` for R2. */
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Public base URL objects are served from, without a trailing slash. */
  publicBaseUrl: string;
};

/**
 * StorageProvider for any S3-compatible service. Pass `client` only in tests.
 */
export function createS3StorageProvider(config: S3StorageConfig, client?: S3Client): StorageProvider {
  const s3 =
    client ??
    new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      // Newer SDKs add checksum headers by default; R2 and other S3-compatible services may reject
      // them, and a browser upload could not send a matching checksum anyway
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });

  return {
    async createUploadUrl({ key, contentType, contentLength, expiresInSeconds }): Promise<UploadTarget> {
      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: contentLength,
      });
      const url = await getSignedUrl(s3, command, {
        expiresIn: expiresInSeconds,
        // Sign these so the bucket refuses any other type or size
        signableHeaders: new Set(["content-type", "content-length"]),
      });
      return {
        url,
        method: "PUT",
        // The browser sets Content-Length itself from the body; it only has to send the type
        headers: { "Content-Type": contentType },
        expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
      };
    },

    async headObject(key: string): Promise<StoredObject | null> {
      try {
        const result = await s3.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
        return { contentType: result.ContentType ?? null, size: result.ContentLength ?? 0 };
      } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
      }
    },

    async deleteObject(key: string): Promise<void> {
      await s3.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    },

    publicUrl(key: string): string {
      return `${config.publicBaseUrl}/${key.split("/").map(encodeURIComponent).join("/")}`;
    },
  };
}

function isNotFound(error: unknown): boolean {
  return (
    error instanceof NotFound ||
    (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404)
  );
}
