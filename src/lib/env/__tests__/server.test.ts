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

  it("never includes secret values in the error", () => {
    const secret = "super-secret-value";
    expect(() =>
      parseServerEnv({ ...VALID, FIREBASE_CLIENT_EMAIL: secret }),
    ).toThrow(expect.objectContaining({ message: expect.not.stringContaining(secret) }));
  });
});
