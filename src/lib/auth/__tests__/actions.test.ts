import { beforeEach, describe, expect, it, vi } from "vitest";

import { createSession, endSession, getSessionStatus } from "@/lib/auth/actions";
import { clearSessionCookie, getSessionUserId, setSessionCookie, verifyIdToken } from "@/lib/auth/session";
import { USER_ROLE, type UserDocument } from "@/lib/db/types";
import { createUserIfMissing, getUserById } from "@/lib/db/user-repository";

vi.mock("@/lib/auth/session", () => ({
  clearSessionCookie: vi.fn(),
  getSessionUserId: vi.fn(),
  setSessionCookie: vi.fn(),
  verifyIdToken: vi.fn(),
}));
vi.mock("@/lib/db/user-repository", () => ({ createUserIfMissing: vi.fn(), getUserById: vi.fn() }));

const identity = { uid: "user-1", email: "a@example.com", name: "An" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getSessionStatus", () => {
  it.each([
    [USER_ROLE.USER, false],
    [USER_ROLE.ADMIN, true],
  ])("returns the session user id and whether a %s is an admin", async (role, isAdmin) => {
    vi.mocked(getSessionUserId).mockResolvedValue("user-1");
    vi.mocked(getUserById).mockResolvedValue({ role } as UserDocument);

    await expect(getSessionStatus()).resolves.toEqual({ userId: "user-1", isAdmin });
    expect(getUserById).toHaveBeenCalledWith("user-1");
  });

  it("reports no user and no admin without a session, skipping Firestore", async () => {
    vi.mocked(getSessionUserId).mockResolvedValue(null);

    await expect(getSessionStatus()).resolves.toEqual({ userId: null, isAdmin: false });
    expect(getUserById).not.toHaveBeenCalled();
  });

  it("is not an admin when the user document is missing", async () => {
    vi.mocked(getSessionUserId).mockResolvedValue("user-1");
    vi.mocked(getUserById).mockResolvedValue(null);

    await expect(getSessionStatus()).resolves.toEqual({ userId: "user-1", isAdmin: false });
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
