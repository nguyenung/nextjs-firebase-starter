import { FieldValue, Timestamp, type Transaction } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createOrder,
  getOrderByCode,
  getOrderByCodeInTransaction,
  updateOrderInTransaction,
} from "@/lib/db/order-repository";
import { ORDER_STATUS } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

vi.mock("@/lib/firebase/admin", () => ({ getAdminDb: vi.fn() }));

const docRef = { create: vi.fn(), get: vi.fn() };
const collection = { doc: vi.fn(() => docRef) };
const db = { collection: vi.fn(() => collection) };
const tx = { get: vi.fn(), update: vi.fn() };
const transaction = tx as unknown as Transaction;

const newOrder = { orderCode: "DH123456", userId: "user-1", productCode: "basic", productName: "Gói cơ bản", listPrice: 199000, productDiscount: 0, promoCode: null, promoDiscount: 0, amount: 199000 };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAdminDb).mockReturnValue(db as unknown as ReturnType<typeof getAdminDb>);
});

describe("createOrder", () => {
  it("creates orders/{orderCode} as a pending, unpaid order", async () => {
    await expect(createOrder(newOrder)).resolves.toBe("created");

    expect(db.collection).toHaveBeenCalledWith("orders");
    expect(collection.doc).toHaveBeenCalledWith("DH123456");
    expect(docRef.create).toHaveBeenCalledWith({
      ...newOrder,
      paidAmount: 0,
      status: ORDER_STATUS.PENDING,
      paidAt: null,
      needsAttention: false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  it("reports a taken order code instead of overwriting", async () => {
    docRef.create.mockRejectedValue(Object.assign(new Error("ALREADY_EXISTS"), { code: 6 }));

    await expect(createOrder(newOrder)).resolves.toBe("already_exists");
  });

  it("rethrows other Firestore errors", async () => {
    docRef.create.mockRejectedValue(Object.assign(new Error("UNAVAILABLE"), { code: 14 }));

    await expect(createOrder(newOrder)).rejects.toThrow("UNAVAILABLE");
  });
});

describe("getOrderByCode", () => {
  it("returns the stored order", async () => {
    const stored = { ...newOrder, status: ORDER_STATUS.PAID };
    docRef.get.mockResolvedValue({ exists: true, data: () => stored });

    await expect(getOrderByCode("DH123456")).resolves.toEqual(stored);
    expect(collection.doc).toHaveBeenCalledWith("DH123456");
  });

  it("returns null for an unknown code", async () => {
    docRef.get.mockResolvedValue({ exists: false, data: () => undefined });

    await expect(getOrderByCode("UNKNOWN")).resolves.toBeNull();
  });
});

describe("getOrderByCodeInTransaction", () => {
  it("reads through the transaction", async () => {
    const stored = { ...newOrder, status: ORDER_STATUS.PENDING };
    tx.get.mockResolvedValue({ exists: true, data: () => stored });

    await expect(getOrderByCodeInTransaction(transaction, "DH123456")).resolves.toEqual(stored);
    expect(tx.get).toHaveBeenCalledWith(docRef);
    expect(docRef.get).not.toHaveBeenCalled();
  });

  it("returns null for an unknown code", async () => {
    tx.get.mockResolvedValue({ exists: false, data: () => undefined });

    await expect(getOrderByCodeInTransaction(transaction, "UNKNOWN")).resolves.toBeNull();
  });
});

describe("updateOrderInTransaction", () => {
  it("applies the patch and refreshes updatedAt", () => {
    const paidAt = Timestamp.now();

    updateOrderInTransaction(transaction, "DH123456", {
      paidAmount: 199000,
      status: ORDER_STATUS.PAID,
      paidAt,
    });

    expect(tx.update).toHaveBeenCalledWith(docRef, {
      paidAmount: 199000,
      status: ORDER_STATUS.PAID,
      paidAt,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
});
