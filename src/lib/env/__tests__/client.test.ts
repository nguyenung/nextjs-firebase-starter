import { describe, expect, it } from "vitest";

import { parseClientEnv } from "@/lib/env/client";

const VALID = {
  NEXT_PUBLIC_FIREBASE_API_KEY: "api-key",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-project.firebaseapp.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-project",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:123:web:abc",
};

describe("parseClientEnv", () => {
  it("accepts a complete env", () => {
    expect(parseClientEnv(VALID)).toEqual(VALID);
  });

  it("lists every missing variable by name", () => {
    expect(() => parseClientEnv({})).toThrow(
      "Invalid client environment variables: NEXT_PUBLIC_FIREBASE_API_KEY, " +
        "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID, NEXT_PUBLIC_FIREBASE_APP_ID",
    );
  });
});
