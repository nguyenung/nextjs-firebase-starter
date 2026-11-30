import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import { USER_ROLE } from "@/lib/db/types";
import { getUsersByIds } from "@/lib/db/user-repository";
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
