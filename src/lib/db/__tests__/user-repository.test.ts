import { FieldValue } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { USER_ROLE } from "@/lib/db/types";
import { createUserIfMissing, getUserById } from "@/lib/db/user-repository";
import { getAdminDb } from "@/lib/firebase/admin";

vi.mock("@/lib/firebase/admin", () => ({ getAdminDb: vi.fn() }));

const docRef = { create: vi.fn(), get: vi.fn() };
const collection = { doc: vi.fn(() => docRef) };
const db = { collection: vi.fn(() => collection) };

const user = { uid: "user-1", email: "a@example.com", name: "An" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAdminDb).mockReturnValue(db as unknown as ReturnType<typeof getAdminDb>);
});

describe("createUserIfMissing", () => {
  it("creates users/{uid} with the default role and server timestamps", async () => {
    await expect(createUserIfMissing(user)).resolves.toBe(true);

    expect(db.collection).toHaveBeenCalledWith("users");
    expect(collection.doc).toHaveBeenCalledWith("user-1");
    expect(docRef.create).toHaveBeenCalledWith({
      email: "a@example.com",
      name: "An",
      role: USER_ROLE.USER,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  it("leaves an existing document untouched", async () => {
    docRef.create.mockRejectedValue(Object.assign(new Error("ALREADY_EXISTS"), { code: 6 }));

    await expect(createUserIfMissing(user)).resolves.toBe(false);
  });

  it("rethrows other Firestore errors", async () => {
    docRef.create.mockRejectedValue(Object.assign(new Error("UNAVAILABLE"), { code: 14 }));

    await expect(createUserIfMissing(user)).rejects.toThrow("UNAVAILABLE");
  });
});

describe("getUserById", () => {
  it("returns the stored document", async () => {
    const stored = { email: "a@example.com", name: "An", role: USER_ROLE.ADMIN };
    docRef.get.mockResolvedValue({ exists: true, data: () => stored });

    await expect(getUserById("user-1")).resolves.toEqual(stored);
    expect(collection.doc).toHaveBeenCalledWith("user-1");
  });

  it("returns null when the document does not exist", async () => {
    docRef.get.mockResolvedValue({ exists: false, data: () => undefined });

    await expect(getUserById("missing")).resolves.toBeNull();
  });
});
