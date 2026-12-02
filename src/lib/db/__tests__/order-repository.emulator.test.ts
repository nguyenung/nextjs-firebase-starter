import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createOrder,
  getOrderByCode,
  type NewOrder,
  getOrderByCodeInTransaction,
  countOrdersNeedingAttention,
  listOrders,
  listOrdersByUser,
  updateOrderInTransaction,
} from "@/lib/db/order-repository";
import { ORDER_STATUS } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

const newOrder = { orderCode: "DH-TEST-1", userId: "user-1", productCode: "basic", productName: "Gói cơ bản", listPrice: 199000, productDiscount: 0, promoCode: null, promoDiscount: 0, amount: 199000 };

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
    expect(order).toMatchObject({
      ...newOrder,
      paidAmount: 0,
      status: ORDER_STATUS.PENDING,
      paidAt: null,
      needsAttention: false,
    });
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

  it("pages through all orders, newest first, with the total and each page's offset", async () => {
    for (const code of ["DH-P-1", "DH-P-2", "DH-P-3", "DH-P-4", "DH-P-5"]) {
      await createOrder({ ...newOrder, orderCode: code, userId: code === "DH-P-3" ? "user-2" : "user-1" });
    }

    const first = await listOrders({ limit: 2, after: null, since: null });
    expect(first).toMatchObject({ offset: 0, total: 5, nextCursor: "DH-P-4" });
    expect(first.items.map((order) => order.orderCode)).toEqual(["DH-P-5", "DH-P-4"]);

    const second = await listOrders({ limit: 2, after: first.nextCursor, since: null });
    expect(second).toMatchObject({ offset: 2, total: 5 });
    expect(second.items.map((order) => order.orderCode)).toEqual(["DH-P-3", "DH-P-2"]);

    const last = await listOrders({ limit: 2, after: second.nextCursor, since: null });
    expect(last).toMatchObject({ offset: 4, total: 5, nextCursor: null });
    expect(last.items.map((order) => order.orderCode)).toEqual(["DH-P-1"]);
  });

  it("lists and counts only orders created since a date", async () => {
    for (const code of ["DH-T-OLD", "DH-T-NEW-1", "DH-T-NEW-2"]) await createOrder({ ...newOrder, orderCode: code });
    await getAdminDb()
      .collection("orders")
      .doc("DH-T-OLD")
      .update({ createdAt: Timestamp.fromDate(new Date("2020-01-01T00:00:00Z")) });

    const page = await listOrders({ limit: 10, after: null, since: new Date("2025-01-01T00:00:00Z") });

    expect(page.items.map((order) => order.orderCode)).toEqual(["DH-T-NEW-2", "DH-T-NEW-1"]);
    expect(page.total).toBe(2);
  });

  it("lists and counts only orders that need attention, whenever they were created", async () => {
    for (const code of ["DH-A-1", "DH-A-2", "DH-A-3"]) await createOrder({ ...newOrder, orderCode: code });
    const orders = getAdminDb().collection("orders");
    await orders.doc("DH-A-1").update({ needsAttention: true, createdAt: Timestamp.fromDate(new Date("2020-01-01")) });
    await orders.doc("DH-A-3").update({ needsAttention: true });

    await expect(countOrdersNeedingAttention()).resolves.toBe(2);
    const page = await listOrders({ limit: 10, after: null, since: null, needsAttention: true });
    expect(page.items.map((order) => order.orderCode)).toEqual(["DH-A-3", "DH-A-1"]);
    expect(page.total).toBe(2);
  });

  it("has no next page when the orders fill the page exactly", async () => {
    await createOrder({ ...newOrder, orderCode: "DH-E-1" });
    await createOrder({ ...newOrder, orderCode: "DH-E-2" });

    await expect(listOrders({ limit: 2, after: null, since: null })).resolves.toMatchObject({ nextCursor: null });
  });

  it("starts from the first page for an unknown cursor", async () => {
    await createOrder(newOrder);

    const page = await listOrders({ limit: 2, after: "DH-GONE", since: null });
    expect(page).toMatchObject({ offset: 0, total: 1 });
    expect(page.items.map((order) => order.orderCode)).toEqual([newOrder.orderCode]);
  });

  it("fails the transaction instead of creating an order that does not exist", async () => {
    await expect(
      getAdminDb().runTransaction(async (tx) => {
        updateOrderInTransaction(tx, "DH-UNKNOWN", { status: ORDER_STATUS.PAID });
      }),
    ).rejects.toThrow();
    await expect(getOrderByCode("DH-UNKNOWN")).resolves.toBeNull();
  });

  it("filters by customer, product and promo code, together or alone", async () => {
    const order = (orderCode: string, fields: Partial<NewOrder>) => createOrder({ ...newOrder, orderCode, ...fields });
    await order("DH-F1", { userId: "user-1", productCode: "basic", promoCode: null });
    await order("DH-F2", { userId: "user-1", productCode: "pro", promoCode: "WELCOME10" });
    await order("DH-F3", { userId: "user-2", productCode: "pro", promoCode: "WELCOME10" });
    await order("DH-F4", { userId: "user-2", productCode: "pro", promoCode: "SAVE50K" });

    const codes = async (filters: Parameters<typeof listOrders>[0]) =>
      (await listOrders(filters)).items.map((item) => item.orderCode);
    const base = { limit: 10, after: null, since: null };

    await expect(codes({ ...base, userId: "user-1" })).resolves.toEqual(["DH-F2", "DH-F1"]);
    await expect(codes({ ...base, productCode: "pro" })).resolves.toEqual(["DH-F4", "DH-F3", "DH-F2"]);
    await expect(codes({ ...base, promoCode: "WELCOME10" })).resolves.toEqual(["DH-F3", "DH-F2"]);
    await expect(codes({ ...base, userId: "user-2", productCode: "pro", promoCode: "WELCOME10" })).resolves.toEqual([
      "DH-F3",
    ]);
    await expect(listOrders({ ...base, productCode: "pro", promoCode: "WELCOME10" })).resolves.toMatchObject({ total: 2 });
  });

  it("filters by a creation range, start included and end excluded", async () => {
    const orders = getAdminDb().collection("orders");
    for (const [orderCode, iso] of [
      ["DH-R1", "2026-11-30T16:59:59Z"],
      ["DH-R2", "2026-11-30T17:00:00Z"],
      ["DH-R3", "2026-12-01T16:59:59Z"],
      ["DH-R4", "2026-12-01T17:00:00Z"],
    ]) {
      await createOrder({ ...newOrder, orderCode });
      await orders.doc(orderCode).update({ createdAt: Timestamp.fromDate(new Date(iso)) });
    }

    const page = await listOrders({
      limit: 10,
      after: null,
      since: new Date("2026-11-30T17:00:00Z"),
      until: new Date("2026-12-01T17:00:00Z"),
    });

    expect(page.items.map((item) => item.orderCode)).toEqual(["DH-R3", "DH-R2"]);
    expect(page.total).toBe(2);
  });
});

