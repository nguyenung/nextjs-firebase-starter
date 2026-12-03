import { describe, expect, it } from "vitest";

import { parseServerEnv } from "@/lib/env/server";

const VALID = {
  FIREBASE_PROJECT_ID: "demo-project",
  FIREBASE_CLIENT_EMAIL: "sa@demo-project.iam.gserviceaccount.com",
  FIREBASE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n",
};

describe("parseServerEnv", () => {
  it("accepts a complete env", () => {
    expect(parseServerEnv(VALID)).toMatchObject({ FIREBASE_PROJECT_ID: "demo-project" });
  });

  it("turns escaped \\n sequences in the private key into real newlines", () => {
    expect(parseServerEnv(VALID).FIREBASE_PRIVATE_KEY).toBe(
      "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
    );
  });

  it("drops variables that are not in the schema", () => {
    expect(parseServerEnv({ ...VALID, PATH: "/usr/bin" })).not.toHaveProperty("PATH");
  });

  it.each([
    ["missing", { ...VALID, FIREBASE_PROJECT_ID: undefined }],
    ["empty", { ...VALID, FIREBASE_PROJECT_ID: "" }],
  ])("rejects a %s required variable by name", (_, source) => {
    expect(() => parseServerEnv(source)).toThrow(
      "Invalid server environment variables: FIREBASE_PROJECT_ID",
    );
  });

  it("rejects a client email that is not an email", () => {
    expect(() => parseServerEnv({ ...VALID, FIREBASE_CLIENT_EMAIL: "not-an-email" })).toThrow(
      "FIREBASE_CLIENT_EMAIL",
    );
  });

  it.each(["FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY"])(
    "requires %s when not using the emulator",
    (key) => {
      expect(() => parseServerEnv({ ...VALID, [key]: undefined })).toThrow(
        `Invalid server environment variables: ${key}`,
      );
    },
  );

  it("does not require service account credentials when using the emulator", () => {
    const env = parseServerEnv({
      FIREBASE_PROJECT_ID: "demo-project",
      FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
    });

    expect(env).toMatchObject({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" });
    expect(env.FIREBASE_PRIVATE_KEY).toBeUndefined();
  });

  it("keeps notification channels in dry-run mode by default", () => {
    expect(parseServerEnv(VALID)).toMatchObject({ EMAIL_DELIVERY_ENABLED: false, TELEGRAM_DELIVERY_ENABLED: false });
  });

  it.each([
    ["EMAIL_DELIVERY_ENABLED", "RESEND_API_KEY, EMAIL_FROM"],
    ["TELEGRAM_DELIVERY_ENABLED", "TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID"],
  ])("requires the channel config when %s is true", (flag, keys) => {
    expect(() => parseServerEnv({ ...VALID, [flag]: "true" })).toThrow(
      `Invalid server environment variables: ${keys}`,
    );
  });

  it("enables a channel that has its config", () => {
    const env = parseServerEnv({
      ...VALID,
      TELEGRAM_DELIVERY_ENABLED: "true",
      TELEGRAM_BOT_TOKEN: "123:abc",
      TELEGRAM_CHAT_ID: "-100200",
    });

    expect(env.TELEGRAM_DELIVERY_ENABLED).toBe(true);
  });

  it("rejects a short CRON_SECRET", () => {
    expect(() => parseServerEnv({ ...VALID, CRON_SECRET: "short" })).toThrow("CRON_SECRET");
  });

  it("never includes secret values in the error", () => {
    const secret = "super-secret-value";
    expect(() =>
      parseServerEnv({ ...VALID, FIREBASE_CLIENT_EMAIL: secret }),
    ).toThrow(expect.objectContaining({ message: expect.not.stringContaining(secret) }));
  });

  describe("media storage", () => {
    const STORAGE = {
      STORAGE_ENDPOINT: "https://account.r2.cloudflarestorage.com",
      STORAGE_BUCKET: "media-dev",
      STORAGE_ACCESS_KEY_ID: "key",
      STORAGE_SECRET_ACCESS_KEY: "secret",
      STORAGE_PUBLIC_BASE_URL: "https://pub-abc.r2.dev/",
    };

    it("is optional", () => {
      expect(parseServerEnv(VALID).STORAGE_BUCKET).toBeUndefined();
    });

    it("accepts a complete config, trimming the public URL's trailing slash", () => {
      expect(parseServerEnv({ ...VALID, ...STORAGE })).toMatchObject({
        STORAGE_BUCKET: "media-dev",
        STORAGE_PUBLIC_BASE_URL: "https://pub-abc.r2.dev",
      });
    });

    it("rejects a partial config, naming what is missing", () => {
      expect(() => parseServerEnv({ ...VALID, STORAGE_BUCKET: "media-dev" })).toThrow(
        "STORAGE_ENDPOINT, STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY, STORAGE_PUBLIC_BASE_URL",
      );
    });
  });
});

