import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { attachToOrder, ignore } from "@/app/(admin)/admin/transactions/[sepayId]/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { USER_ROLE } from "@/lib/db/types";
import { attachTransactionToOrder, ignoreTransaction } from "@/lib/payments/reconcile";

class RedirectError extends Error {}

vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/payments/reconcile", () => ({ attachTransactionToOrder: vi.fn(), ignoreTransaction: vi.fn() }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const IDLE = { status: "idle" } as const;
const ADMIN = { id: "admin-1", email: "admin@example.com" };

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ ...ADMIN, name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
  vi.mocked(attachTransactionToOrder).mockResolvedValue({ outcome: "attached", status: "paid" });
  vi.mocked(ignoreTransaction).mockResolvedValue({ outcome: "ignored" });
});

describe("attachToOrder", () => {
  it("normalizes the typed order code, passes the admin, and refreshes the page", async () => {
    await expect(attachToOrder(IDLE, form({ sepayId: "7001", orderCode: " dh00000888 ", note: "" }))).resolves.toEqual({
      status: "saved",
    });

    expect(attachTransactionToOrder).toHaveBeenCalledWith({
      sepayId: "7001",
      orderCode: "DH00000888",
      note: null,
      admin: ADMIN,
    });
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ["a SePay id that is not a number", { sepayId: "a/b", orderCode: "DH1" }],
    ["an order code with a slash", { sepayId: "7001", orderCode: "orders/x" }],
    ["an empty order code", { sepayId: "7001", orderCode: "  " }],
  ])("rejects %s without calling the service", async (_, fields) => {
    await expect(attachToOrder(IDLE, form(fields))).resolves.toMatchObject({ status: "error" });
    expect(attachTransactionToOrder).not.toHaveBeenCalled();
  });

  it.each([
    [{ outcome: "order_not_found" }, "Không tìm thấy đơn DH1."],
    [{ outcome: "not_unmatched" }, "Giao dịch này đã được xử lý."],
    [{ outcome: "transaction_not_found" }, "Không tìm thấy giao dịch."],
  ] as const)("explains %o", async (outcome, message) => {
    vi.mocked(attachTransactionToOrder).mockResolvedValue(outcome);

    await expect(attachToOrder(IDLE, form({ sepayId: "7001", orderCode: "DH1" }))).resolves.toEqual({
      status: "error",
      message,
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("checks the admin role before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(attachToOrder(IDLE, form({ sepayId: "7001", orderCode: "DH1" }))).rejects.toThrow(RedirectError);
    expect(attachTransactionToOrder).not.toHaveBeenCalled();
  });
});

describe("ignore", () => {
  it("ignores with the trimmed reason", async () => {
    await expect(ignore(IDLE, form({ sepayId: "7101", note: "  Chuyển nhầm  " }))).resolves.toEqual({ status: "saved" });

    expect(ignoreTransaction).toHaveBeenCalledWith({ sepayId: "7101", note: "Chuyển nhầm", admin: ADMIN });
  });

  it("requires a reason", async () => {
    await expect(ignore(IDLE, form({ sepayId: "7101", note: "   " }))).resolves.toMatchObject({ status: "error" });
    expect(ignoreTransaction).not.toHaveBeenCalled();
  });

  it("reports a failure without details", async () => {
    vi.mocked(ignoreTransaction).mockRejectedValue(new Error("Firestore unavailable"));

    await expect(ignore(IDLE, form({ sepayId: "7101", note: "x" }))).resolves.toEqual({
      status: "error",
      message: "Không lưu được. Vui lòng thử lại.",
    });
  });
});
