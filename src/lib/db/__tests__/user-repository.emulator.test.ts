import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { USER_ROLE } from "@/lib/db/types";
import { findUserIdByEmail, getUserById, getUsersByIds, listUsers, setNotificationsReadAt } from "@/lib/db/user-repository";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(getAdminDb().collection("users"));
});

describe("getUsersByIds on the emulator", () => {
  it("returns existing users by id, skipping missing ones and duplicates", async () => {
    const now = Timestamp.now();
    const users = getAdminDb().collection("users");
    await users.doc("a").set({ email: "a@example.com", name: "A", role: USER_ROLE.USER, createdAt: now, updatedAt: now });
    await users.doc("b").set({ email: "b@example.com", name: "B", role: USER_ROLE.ADMIN, createdAt: now, updatedAt: now });

    const result = await getUsersByIds(["a", "missing", "b", "a"]);

    expect([...result.keys()].sort()).toEqual(["a", "b"]);
    expect(result.get("b")?.email).toBe("b@example.com");
  });

  it("skips Firestore for an empty list", async () => {
    await expect(getUsersByIds([])).resolves.toEqual(new Map());
  });
});

describe("listUsers on the emulator", () => {
  it("pages through users newest first, with the total and each page's offset", async () => {
    const users = getAdminDb().collection("users");
    for (const [i, id] of ["u1", "u2", "u3"].entries()) {
      const at = Timestamp.fromMillis(1_000 * (i + 1));
      await users.doc(id).set({ email: `${id}@example.com`, name: null, role: USER_ROLE.USER, createdAt: at, updatedAt: at });
    }

    const first = await listUsers({ limit: 2, after: null });
    expect(first).toMatchObject({ offset: 0, total: 3, nextCursor: "u2" });
    expect(first.items.map((user) => user.id)).toEqual(["u3", "u2"]);
    expect(first.items[0].email).toBe("u3@example.com");

    const second = await listUsers({ limit: 2, after: first.nextCursor });
    expect(second).toMatchObject({ offset: 2, total: 3, nextCursor: null });
    expect(second.items.map((user) => user.id)).toEqual(["u1"]);
  });
});

describe("setNotificationsReadAt on the emulator", () => {
  it("stores the read marker on the user", async () => {
    const now = Timestamp.now();
    await getAdminDb()
      .collection("users")
      .doc("ada")
      .set({ email: null, name: null, role: USER_ROLE.ADMIN, createdAt: now, updatedAt: now });

    await setNotificationsReadAt("ada", Timestamp.fromMillis(1_700_000_000_000));

    expect((await getUserById("ada"))?.notificationsReadAt?.toMillis()).toBe(1_700_000_000_000);
  });
});

describe("findUserIdByEmail on the emulator", () => {
  it("finds a user by email, ignoring case and surrounding spaces", async () => {
    const now = Timestamp.now();
    await getAdminDb()
      .collection("users")
      .doc("a")
      .set({ email: "an@example.com", name: "An", role: USER_ROLE.USER, createdAt: now, updatedAt: now });

    await expect(findUserIdByEmail("  An@Example.COM ")).resolves.toBe("a");
    await expect(findUserIdByEmail("other@example.com")).resolves.toBeNull();
    await expect(findUserIdByEmail("   ")).resolves.toBeNull();
  });
});

