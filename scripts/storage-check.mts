/**
 * Checks the media bucket set in .env.local (STORAGE_*) end to end, the way an upload uses it:
 * signs a PUT URL, uploads a 1×1 PNG through it, reads it back with HEAD and through the public
 * URL, then deletes it. Touches only `storage-check/<timestamp>.png`, nothing in Firestore.
 *
 *   pnpm storage:check
 *
 * Use it with the development bucket. It cannot check CORS: that only applies to browsers.
 * Runs on Node's built-in TypeScript support, so it reads plain `process.env` (loaded from
 * .env.local by `--env-file`) instead of the app's env helpers. Prints no secrets.
 */
import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const REQUIRED = [
  "STORAGE_ENDPOINT",
  "STORAGE_BUCKET",
  "STORAGE_ACCESS_KEY_ID",
  "STORAGE_SECRET_ACCESS_KEY",
  "STORAGE_PUBLIC_BASE_URL",
] as const;

const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Storage is not configured. Missing in .env.local: ${missing.join(", ")} (see .env.example).`);
  process.exit(1);
}
const env = Object.fromEntries(REQUIRED.map((name) => [name, process.env[name]!])) as Record<
  (typeof REQUIRED)[number],
  string
>;

// The smallest valid PNG: 1×1, transparent
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==",
  "base64",
);
const key = `storage-check/${Date.now()}.png`;
const bucket = env.STORAGE_BUCKET;

const s3 = new S3Client({
  endpoint: env.STORAGE_ENDPOINT,
  region: process.env.STORAGE_REGION || "auto",
  credentials: { accessKeyId: env.STORAGE_ACCESS_KEY_ID, secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

async function step(name: string, run: () => Promise<string | void>): Promise<void> {
  try {
    const detail = await run();
    console.log(`✓ ${name}${detail ? `: ${detail}` : ""}`);
  } catch (error) {
    console.error(`✗ ${name}: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

console.log(`Checking bucket "${bucket}" (object ${key})`);
let uploaded = false;
try {
  await step("Upload through a signed URL", async () => {
    const url = await getSignedUrl(
      s3,
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: "image/png", ContentLength: PNG.length }),
      { expiresIn: 60, signableHeaders: new Set(["content-type", "content-length"]) },
    );
    const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "image/png" }, body: PNG });
    if (!response.ok) throw new Error(`HTTP ${response.status} ${await response.text()}`);
    uploaded = true;
  });

  await step("Read it back (HEAD)", async () => {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    if (head.ContentType !== "image/png" || head.ContentLength !== PNG.length) {
      throw new Error(`got ${head.ContentType}, ${head.ContentLength} bytes`);
    }
    return `${head.ContentType}, ${head.ContentLength} bytes`;
  });

  await step("Fetch it from the public URL", async () => {
    const url = `${env.STORAGE_PUBLIC_BASE_URL.replace(/\/+$/, "")}/${key}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url} (is public access on?)`);
    return url;
  });
} catch {
  process.exitCode = 1;
} finally {
  if (uploaded) {
    await step("Delete it", async () => {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    }).catch(() => {
      process.exitCode = 1;
    });
  }
}
console.log(process.exitCode ? "Storage check failed." : "Storage works. Remember the bucket CORS rule for browser uploads.");
