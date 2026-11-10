import { beforeEach, describe, expect, it, vi } from "vitest";

import { createSession, endSession, getSessionStatus } from "@/lib/auth/actions";
import { clearSessionCookie, createSessionCookie, getSessionUserId } from "@/lib/auth/session";

vi.mock("@/lib/auth/session", () => ({
  clearSessionCookie: vi.fn(),
  createSessionCookie: vi.fn(),
  getSessionUserId: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getSessionStatus", () => {
  it("returns the session user id", async () => {
    vi.mocked(getSessionUserId).mockResolvedValue("user-1");
    await expect(getSessionStatus()).resolves.toEqual({ userId: "user-1" });
  });
});

describe("createSession", () => {
  it("returns the user id when the session cookie is created", async () => {
    vi.mocked(createSessionCookie).mockResolvedValue("user-1");

    await expect(createSession("id-token")).resolves.toEqual({ success: true, userId: "user-1" });
  });

  it.each([
    ["an empty string", ""],
    ["a non-string", { token: "x" }],
    ["undefined", undefined],
  ])("rejects %s without calling Firebase", async (_, idToken) => {
    await expect(createSession(idToken)).resolves.toEqual({ success: false, error: "Invalid ID token" });
    expect(createSessionCookie).not.toHaveBeenCalled();
  });

  it("returns a generic error when Firebase rejects the token", async () => {
    vi.mocked(createSessionCookie).mockRejectedValue(new Error("auth/id-token-expired: details"));

    await expect(createSession("expired")).resolves.toEqual({
      success: false,
      error: "Could not create session",
    });
  });
});

describe("endSession", () => {
  it("clears the session cookie", async () => {
    await endSession();
    expect(clearSessionCookie).toHaveBeenCalled();
  });
});
