import { cookies } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearSessionCookie,
  getSessionUserId,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifyIdToken,
} from "@/lib/auth/session";
import { getAdminAuth } from "@/lib/firebase/admin";
import { STATS_PERIOD_COOKIE } from "@/lib/ui-preferences";

const cookieStore = { get: vi.fn(), set: vi.fn(), delete: vi.fn() };
const adminAuth = {
  verifyIdToken: vi.fn(),
  createSessionCookie: vi.fn(),
  verifySessionCookie: vi.fn(),
};

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/firebase/admin", () => ({ getAdminAuth: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(cookies).mockResolvedValue(cookieStore as unknown as Awaited<ReturnType<typeof cookies>>);
  vi.mocked(getAdminAuth).mockReturnValue(adminAuth as unknown as ReturnType<typeof getAdminAuth>);
});

describe("verifyIdToken", () => {
  it("returns the identity claims of a valid ID token", async () => {
    adminAuth.verifyIdToken.mockResolvedValue({ uid: "user-1", email: "a@example.com", name: "An" });

    await expect(verifyIdToken("id-token")).resolves.toEqual({
      uid: "user-1",
      email: "a@example.com",
      name: "An",
    });
  });

  it("maps missing claims to null", async () => {
    adminAuth.verifyIdToken.mockResolvedValue({ uid: "user-1" });

    await expect(verifyIdToken("id-token")).resolves.toEqual({ uid: "user-1", email: null, name: null });
  });

  it("throws when the ID token is invalid", async () => {
    adminAuth.verifyIdToken.mockRejectedValue(new Error("auth/argument-error"));

    await expect(verifyIdToken("bad-token")).rejects.toThrow();
  });
});

describe("setSessionCookie", () => {
  it("exchanges the ID token for an httpOnly session cookie", async () => {
    adminAuth.createSessionCookie.mockResolvedValue("session-value");

    await setSessionCookie("id-token");

    expect(adminAuth.createSessionCookie).toHaveBeenCalledWith("id-token", {
      expiresIn: 5 * 24 * 60 * 60 * 1000,
    });
    expect(cookieStore.set).toHaveBeenCalledWith(
      SESSION_COOKIE_NAME,
      "session-value",
      expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 5 * 24 * 60 * 60 }),
    );
  });

  it("sets no cookie when Firebase rejects the ID token", async () => {
    adminAuth.createSessionCookie.mockRejectedValue(new Error("auth/invalid-id-token"));

    await expect(setSessionCookie("bad-token")).rejects.toThrow();
    expect(cookieStore.set).not.toHaveBeenCalled();
  });
});

describe("clearSessionCookie", () => {
  it("deletes the session cookie and the UI preferences", async () => {
    await clearSessionCookie();
    expect(cookieStore.delete).toHaveBeenCalledWith(SESSION_COOKIE_NAME);
    expect(cookieStore.delete).toHaveBeenCalledWith(STATS_PERIOD_COOKIE);
  });
});

describe("getSessionUserId", () => {
  it("returns the uid of a valid session cookie", async () => {
    cookieStore.get.mockReturnValue({ value: "session-value" });
    adminAuth.verifySessionCookie.mockResolvedValue({ uid: "user-1" });

    await expect(getSessionUserId()).resolves.toBe("user-1");
    expect(adminAuth.verifySessionCookie).toHaveBeenCalledWith("session-value");
  });

  it("returns null without a cookie and skips verification", async () => {
    cookieStore.get.mockReturnValue(undefined);

    await expect(getSessionUserId()).resolves.toBeNull();
    expect(adminAuth.verifySessionCookie).not.toHaveBeenCalled();
  });

  it("returns null for an expired or tampered cookie", async () => {
    cookieStore.get.mockReturnValue({ value: "expired" });
    adminAuth.verifySessionCookie.mockRejectedValue(new Error("auth/session-cookie-expired"));

    await expect(getSessionUserId()).resolves.toBeNull();
  });
});
