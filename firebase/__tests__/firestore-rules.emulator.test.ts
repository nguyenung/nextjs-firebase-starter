import { readFileSync } from "node:fs";

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

import { getServerEnv } from "@/lib/env/server";

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  // Host comes from FIRESTORE_EMULATOR_HOST (vitest.emulator.config.mts)
  testEnv = await initializeTestEnvironment({
    projectId: getServerEnv().FIREBASE_PROJECT_ID,
    firestore: { rules: readFileSync("firebase/firestore.rules", "utf8") },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await db.doc("orders/DH-ALICE").set({ orderCode: "DH-ALICE", userId: "alice", amount: 199000 });
    await db.doc("users/alice").set({ email: "alice@example.com", role: "user" });
    await db.doc("users/ada").set({ email: "ada@example.com", role: "admin" });
    await db.doc("adminNotifications/payment_1").set({ type: "payment_received", amount: 199000 });
    await db.doc("settings/site").set({ sendUserPaymentEmail: true });
    await db.doc("orders/DH-ALICE/notes/n1").set({ kind: "note", text: "Admin only", authorId: "admin" });
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

function asAlice() {
  return testEnv.authenticatedContext("alice").firestore();
}

describe("orders", () => {
  it("lets the owner read their order", async () => {
    await assertSucceeds(asAlice().doc("orders/DH-ALICE").get());
  });

  it("denies another signed-in user", async () => {
    await assertFails(testEnv.authenticatedContext("bob").firestore().doc("orders/DH-ALICE").get());
  });

  it("denies signed-out visitors", async () => {
    await assertFails(testEnv.unauthenticatedContext().firestore().doc("orders/DH-ALICE").get());
  });

  it("denies reading an order that does not exist", async () => {
    await assertFails(asAlice().doc("orders/DH-MISSING").get());
  });

  it("denies queries, even over the owner's own orders", async () => {
    await assertFails(asAlice().collection("orders").where("userId", "==", "alice").get());
  });

  it("denies the owner the admin notes on their order", async () => {
    await assertFails(asAlice().doc("orders/DH-ALICE/notes/n1").get());
    await assertFails(asAlice().collection("orders/DH-ALICE/notes").get());
    await assertFails(asAlice().doc("orders/DH-ALICE/notes/n2").set({ text: "hi" }));
  });

  it("denies every write from the client, including to the owner's order", async () => {
    const order = asAlice().doc("orders/DH-ALICE");
    await assertFails(order.update({ status: "paid" }));
    await assertFails(order.delete());
    await assertFails(asAlice().doc("orders/DH-NEW").set({ userId: "alice" }));
  });
});

describe("adminNotifications", () => {
  const asAda = () => testEnv.authenticatedContext("ada").firestore();

  it("lets an admin read and list notifications", async () => {
    await assertSucceeds(asAda().doc("adminNotifications/payment_1").get());
    await assertSucceeds(asAda().collection("adminNotifications").orderBy("createdAt", "desc").limit(10).get());
  });

  it("denies a signed-in user who is not an admin", async () => {
    await assertFails(asAlice().doc("adminNotifications/payment_1").get());
    await assertFails(asAlice().collection("adminNotifications").get());
  });

  it("denies a signed-in user without a users document", async () => {
    await assertFails(testEnv.authenticatedContext("nobody").firestore().collection("adminNotifications").get());
  });

  it("denies signed-out visitors", async () => {
    await assertFails(testEnv.unauthenticatedContext().firestore().collection("adminNotifications").get());
  });

  it("denies every write, even from an admin", async () => {
    await assertFails(asAda().doc("adminNotifications/payment_1").update({ amount: 1 }));
    await assertFails(asAda().doc("adminNotifications/payment_2").set({ amount: 1 }));
    await assertFails(asAda().doc("adminNotifications/payment_1").delete());
  });
});

describe("other collections", () => {
  it("denies reading the user's own users document", async () => {
    await assertFails(asAlice().doc("users/alice").get());
  });

  it("denies writing users, which would allow granting the admin role", async () => {
    await assertFails(asAlice().doc("users/alice").set({ role: "admin" }));
  });

  it("denies reading settings", async () => {
    await assertFails(asAlice().doc("settings/site").get());
  });
});
