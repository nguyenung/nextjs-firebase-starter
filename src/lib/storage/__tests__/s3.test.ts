import { DeleteObjectCommand, HeadObjectCommand, NotFound, S3Client } from "@aws-sdk/client-s3";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createS3StorageProvider } from "@/lib/storage/s3";

const CONFIG = {
  endpoint: "https://account123.r2.cloudflarestorage.com",
  region: "auto",
  bucket: "media-dev",
  accessKeyId: "test-access-key",
  secretAccessKey: "test-secret-key",
  publicBaseUrl: "https://media.example.com",
};

function provider() {
  const client = new S3Client({
    endpoint: CONFIG.endpoint,
    region: CONFIG.region,
    credentials: { accessKeyId: CONFIG.accessKeyId, secretAccessKey: CONFIG.secretAccessKey },
  });
  const send = vi.spyOn(client, "send");
  return { storage: createS3StorageProvider(CONFIG, client), send };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("S3 storage provider", () => {
  it("signs a PUT for exactly this key, type and size, without calling the network", async () => {
    const { storage, send } = provider();

    const target = await storage.createUploadUrl({
      key: "media/abc.webp",
      contentType: "image/webp",
      contentLength: 1234,
      expiresInSeconds: 300,
    });

    const url = new URL(target.url);
    expect(url.origin + url.pathname).toMatch(/^https:\/\/(media-dev\.)?account123\.r2\.cloudflarestorage\.com\/(media-dev\/)?media\/abc\.webp$/);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(url.searchParams.get("X-Amz-SignedHeaders")?.split(";")).toEqual(
      expect.arrayContaining(["content-length", "content-type", "host"]),
    );
    expect(url.searchParams.get("X-Amz-Credential")).toMatch(/^test-access-key\//);
    expect(target).toMatchObject({ method: "PUT", headers: { "Content-Type": "image/webp" } });
    expect(target.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(send).not.toHaveBeenCalled();
  });

  it("reads an object's type and size", async () => {
    const { storage, send } = provider();
    send.mockResolvedValue({ ContentType: "image/png", ContentLength: 2048 } as never);

    await expect(storage.headObject("media/abc.png")).resolves.toEqual({ contentType: "image/png", size: 2048 });
    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(HeadObjectCommand);
    expect(command.input).toEqual({ Bucket: "media-dev", Key: "media/abc.png" });
  });

  it("reports a missing object as null", async () => {
    const { storage, send } = provider();
    send.mockRejectedValue(new NotFound({ message: "Not Found", $metadata: { httpStatusCode: 404 } }) as never);

    await expect(storage.headObject("media/missing.png")).resolves.toBeNull();
  });

  it("passes other errors on", async () => {
    const { storage, send } = provider();
    send.mockRejectedValue(new Error("network down") as never);

    await expect(storage.headObject("media/abc.png")).rejects.toThrow("network down");
  });

  it("deletes from the configured bucket", async () => {
    const { storage, send } = provider();
    send.mockResolvedValue({} as never);

    await storage.deleteObject("media/abc.png");

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command.input).toEqual({ Bucket: "media-dev", Key: "media/abc.png" });
  });

  it("builds public URLs from the base URL and the key", () => {
    expect(provider().storage.publicUrl("media/a b.png")).toBe("https://media.example.com/media/a%20b.png");
  });
});
