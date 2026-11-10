import { Timestamp } from "firebase-admin/firestore";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireAdmin, requireUser, SIGN_IN_REDIRECT_PATH } from "@/lib/auth/guards";
import { getSessionUserId } from "@/lib/auth/session";
import { USER_ROLE, type UserDocument, type UserRole } from "@/lib/db/types";
import { getUserById } from "@/lib/db/user-repository";

class RedirectError extends Error {}

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new RedirectError(path);
  }),
}));
vi.mock("@/lib/auth/session", () => ({ getSessionUserId: vi.fn() }));
vi.mock("@/lib/db/user-repository", () => ({ getUserById: vi.fn() }));

function userDocument(role: UserRole): UserDocument {
  const now = Timestamp.now();
  return { email: "a@example.com", name: "An", role, createdAt: now, updatedAt: now };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("requireUser", () => {
  it("returns the current user without timestamps", async () => {
    vi.mocked(getSessionUserId).mockResolvedValue("user-1");
    vi.mocked(getUserById).mockResolvedValue(userDocument(USER_ROLE.USER));

    await expect(requireUser()).resolves.toEqual({
      id: "user-1",
      email: "a@example.com",
      name: "An",
      role: USER_ROLE.USER,
    });
    expect(getUserById).toHaveBeenCalledWith("user-1");
  });

  it("redirects without a session and skips Firestore", async () => {
    vi.mocked(getSessionUserId).mockResolvedValue(null);

    await expect(requireUser()).rejects.toThrow(RedirectError);
    expect(redirect).toHaveBeenCalledWith(SIGN_IN_REDIRECT_PATH);
    expect(getUserById).not.toHaveBeenCalled();
  });

  it("redirects when the user document is missing", async () => {
    vi.mocked(getSessionUserId).mockResolvedValue("user-1");
    vi.mocked(getUserById).mockResolvedValue(null);

    await expect(requireUser()).rejects.toThrow(RedirectError);
    expect(redirect).toHaveBeenCalledWith(SIGN_IN_REDIRECT_PATH);
  });
});

describe("requireAdmin", () => {
  it("returns an admin user", async () => {
    vi.mocked(getSessionUserId).mockResolvedValue("admin-1");
    vi.mocked(getUserById).mockResolvedValue(userDocument(USER_ROLE.ADMIN));

    await expect(requireAdmin()).resolves.toMatchObject({ id: "admin-1", role: USER_ROLE.ADMIN });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("redirects a signed-in user without the admin role", async () => {
    vi.mocked(getSessionUserId).mockResolvedValue("user-1");
    vi.mocked(getUserById).mockResolvedValue(userDocument(USER_ROLE.USER));

    await expect(requireAdmin()).rejects.toThrow(RedirectError);
    expect(redirect).toHaveBeenCalledWith(SIGN_IN_REDIRECT_PATH);
  });

  it("redirects without a session", async () => {
    vi.mocked(getSessionUserId).mockResolvedValue(null);

    await expect(requireAdmin()).rejects.toThrow(RedirectError);
  });
});
