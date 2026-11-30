import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createOrder,
  getOrderByCode,
  getOrderByCodeInTransaction,
  listOrdersByUser,
  updateOrderInTransaction,
} from "@/lib/db/order-repository";
import { ORDER_STATUS } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const newOrder = { orderCode: "DH-TEST-1", userId: "user-1", productCode: "basic", amount: 199000 };

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(getAdminDb().collection("orders"));
});

describe("order repository on the emulator", () => {
  it("creates a pending order with server timestamps", async () => {
    await expect(createOrder(newOrder)).resolves.toBe("created");

    const order = await getOrderByCode(newOrder.orderCode);
    expect(order).toMatchObject({ ...newOrder, paidAmount: 0, status: ORDER_STATUS.PENDING, paidAt: null });
    expect(order?.createdAt).toBeInstanceOf(Timestamp);
    expect(order?.updatedAt).toBeInstanceOf(Timestamp);
  });

  it("never overwrites an existing order code", async () => {
    await createOrder(newOrder);

    await expect(createOrder({ ...newOrder, userId: "someone-else" })).resolves.toBe("already_exists");
    await expect(getOrderByCode(newOrder.orderCode)).resolves.toMatchObject({ userId: "user-1" });
  });

  it("returns null for an unknown order code", async () => {
    await expect(getOrderByCode("DH-UNKNOWN")).resolves.toBeNull();
  });

  it("reads and updates an order inside a transaction", async () => {
    await createOrder(newOrder);
    const paidAt = Timestamp.now();

    await getAdminDb().runTransaction(async (tx) => {
      const order = await getOrderByCodeInTransaction(tx, newOrder.orderCode);
      expect(order?.status).toBe(ORDER_STATUS.PENDING);
      updateOrderInTransaction(tx, newOrder.orderCode, {
        paidAmount: newOrder.amount,
        status: ORDER_STATUS.PAID,
        paidAt,
      });
    });

    await expect(getOrderByCode(newOrder.orderCode)).resolves.toMatchObject({
      paidAmount: newOrder.amount,
      status: ORDER_STATUS.PAID,
      paidAt,
    });
  });

  it("lists only the user's orders, newest first, up to the limit", async () => {
    // Sequential creates, so each gets a later server timestamp
    for (const code of ["DH-LIST-1", "DH-LIST-2", "DH-LIST-3"]) {
      await createOrder({ ...newOrder, orderCode: code });
    }
    await createOrder({ ...newOrder, orderCode: "DH-OTHER", userId: "user-2" });

    const orders = await listOrdersByUser("user-1", 2);

    expect(orders.map((order) => order.orderCode)).toEqual(["DH-LIST-3", "DH-LIST-2"]);
  });

  it("fails the transaction instead of creating an order that does not exist", async () => {
    await expect(
      getAdminDb().runTransaction(async (tx) => {
        updateOrderInTransaction(tx, "DH-UNKNOWN", { status: ORDER_STATUS.PAID });
      }),
    ).rejects.toThrow();
    await expect(getOrderByCode("DH-UNKNOWN")).resolves.toBeNull();
  });
});
