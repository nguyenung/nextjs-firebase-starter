import { beforeEach, describe, expect, it, vi } from "vitest";

import { createSession, endSession, getSessionStatus } from "@/lib/auth/actions";
import { clearSessionCookie, getSessionUserId, setSessionCookie, verifyIdToken } from "@/lib/auth/session";
import { createUserIfMissing } from "@/lib/db/user-repository";

vi.mock("@/lib/auth/session", () => ({
  clearSessionCookie: vi.fn(),
  getSessionUserId: vi.fn(),
  setSessionCookie: vi.fn(),
  verifyIdToken: vi.fn(),
}));
vi.mock("@/lib/db/user-repository", () => ({ createUserIfMissing: vi.fn() }));

const identity = { uid: "user-1", email: "a@example.com", name: "An" };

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
  it("creates the user document, then the session cookie", async () => {
    vi.mocked(verifyIdToken).mockResolvedValue(identity);

    await expect(createSession("id-token")).resolves.toEqual({ success: true, userId: "user-1" });

    expect(createUserIfMissing).toHaveBeenCalledWith(identity);
    expect(setSessionCookie).toHaveBeenCalledWith("id-token");
    expect(vi.mocked(createUserIfMissing).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(setSessionCookie).mock.invocationCallOrder[0],
    );
  });

  it.each([
    ["an empty string", ""],
    ["a non-string", { token: "x" }],
    ["undefined", undefined],
  ])("rejects %s without calling Firebase", async (_, idToken) => {
    await expect(createSession(idToken)).resolves.toEqual({ success: false, error: "Invalid ID token" });
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it("returns a generic error and writes nothing when Firebase rejects the token", async () => {
    vi.mocked(verifyIdToken).mockRejectedValue(new Error("auth/id-token-expired: details"));

    await expect(createSession("expired")).resolves.toEqual({
      success: false,
      error: "Could not create session",
    });
    expect(createUserIfMissing).not.toHaveBeenCalled();
    expect(setSessionCookie).not.toHaveBeenCalled();
  });

  it("sets no cookie when the user document cannot be written", async () => {
    vi.mocked(verifyIdToken).mockResolvedValue(identity);
    vi.mocked(createUserIfMissing).mockRejectedValue(new Error("firestore unavailable"));

    await expect(createSession("id-token")).resolves.toEqual({
      success: false,
      error: "Could not create session",
    });
    expect(setSessionCookie).not.toHaveBeenCalled();
  });
});

describe("endSession", () => {
  it("clears the session cookie", async () => {
    await endSession();
    expect(clearSessionCookie).toHaveBeenCalled();
  });
});
