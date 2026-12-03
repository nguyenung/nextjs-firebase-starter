import "server-only";

import { getServerEnv } from "@/lib/env/server";
import type { StorageProvider } from "@/lib/storage/provider";
import { createS3StorageProvider } from "@/lib/storage/s3";

let provider: StorageProvider | null | undefined;

/**
 * The configured storage, or null when the STORAGE_* env is not set (uploads turned off; the env
 * schema guarantees it is either complete or absent).
 */
export function getStorageProvider(): StorageProvider | null {
  if (provider !== undefined) return provider;
  const env = getServerEnv();
  provider =
    env.STORAGE_ENDPOINT &&
    env.STORAGE_BUCKET &&
    env.STORAGE_ACCESS_KEY_ID &&
    env.STORAGE_SECRET_ACCESS_KEY &&
    env.STORAGE_PUBLIC_BASE_URL
      ? createS3StorageProvider({
          endpoint: env.STORAGE_ENDPOINT,
          region: env.STORAGE_REGION ?? "auto",
          bucket: env.STORAGE_BUCKET,
          accessKeyId: env.STORAGE_ACCESS_KEY_ID,
          secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
          publicBaseUrl: env.STORAGE_PUBLIC_BASE_URL,
        })
      : null;
  return provider;
}
