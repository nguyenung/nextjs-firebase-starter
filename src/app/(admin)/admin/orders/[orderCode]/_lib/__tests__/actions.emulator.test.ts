import { beforeEach, describe, expect, it, vi } from "vitest";

import { addNote, markHandled } from "@/app/(admin)/admin/orders/[orderCode]/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { listOrderNotes } from "@/lib/db/order-note-repository";
import { createOrder, getOrderByCode } from "@/lib/db/order-repository";
import { ORDER_NOTE_KIND, USER_ROLE } from "@/lib/db/types";
import { getServerEnv } from "@/lib/env/server";
import { getAdminDb } from "@/lib/firebase/admin";

vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

class RedirectError extends Error {}

const ORDER_CODE = "DH00000555";
const IDLE = { status: "idle" } as const;

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

async function flagOrder(needsAttention: boolean) {
  await getAdminDb().collection("orders").doc(ORDER_CODE).update({ needsAttention });
}

beforeEach(async () => {
  // Wipe only the test project (vitest.emulator.config.mts), never the development data
  const projectId = getServerEnv().FIREBASE_PROJECT_ID;
  if (!projectId.endsWith("-test")) throw new Error(`Refusing to clear project "${projectId}"`);
  await getAdminDb().recursiveDelete(getAdminDb().collection("orders"));

  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ id: "admin-1", email: "admin@example.com", name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
  await createOrder({ orderCode: ORDER_CODE, userId: "user-1", productCode: "basic", productName: "Gói cơ bản", listPrice: 199_000, productDiscount: 0, promoCode: null, promoDiscount: 0, amount: 199_000 });
});

describe("addNote on the emulator", () => {
  it("adds a trimmed note with its author to any order", async () => {
    await expect(addNote(IDLE, form({ orderCode: ORDER_CODE, text: "  Khách gọi hỏi  " }))).resolves.toEqual({
      status: "saved",
    });

    expect(await listOrderNotes(ORDER_CODE)).toEqual([
      expect.objectContaining({
        kind: ORDER_NOTE_KIND.NOTE,
        text: "Khách gọi hỏi",
        authorId: "admin-1",
        authorEmail: "admin@example.com",
      }),
    ]);
    // A plain note does not change the order's attention flag
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ needsAttention: false });
  });

  it.each([
    ["an empty note", { orderCode: ORDER_CODE, text: "   " }],
    ["a note that is too long", { orderCode: ORDER_CODE, text: "x".repeat(2001) }],
    ["an order code with a slash", { orderCode: "orders/x", text: "hi" }],
  ])("rejects %s", async (_, fields) => {
    await expect(addNote(IDLE, form(fields))).resolves.toMatchObject({ status: "error" });
    expect(await listOrderNotes(ORDER_CODE)).toEqual([]);
  });

  it("rejects an unknown order", async () => {
    await expect(addNote(IDLE, form({ orderCode: "DH99999999", text: "hi" }))).resolves.toEqual({
      status: "error",
      message: "Không tìm thấy đơn hàng.",
    });
  });

  it("checks the admin role before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(addNote(IDLE, form({ orderCode: ORDER_CODE, text: "hi" }))).rejects.toThrow(RedirectError);
    expect(await listOrderNotes(ORDER_CODE)).toEqual([]);
  });
});

describe("markHandled on the emulator", () => {
  it("clears the flag and records the resolution note together", async () => {
    await flagOrder(true);

    await expect(markHandled(IDLE, form({ orderCode: ORDER_CODE, text: "Đã hoàn 51.000đ" }))).resolves.toEqual({
      status: "saved",
    });

    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ needsAttention: false });
    expect(await listOrderNotes(ORDER_CODE)).toEqual([
      expect.objectContaining({ kind: ORDER_NOTE_KIND.RESOLUTION, text: "Đã hoàn 51.000đ", authorId: "admin-1" }),
    ]);
  });

  it("requires a note", async () => {
    await flagOrder(true);

    await expect(markHandled(IDLE, form({ orderCode: ORDER_CODE, text: "" }))).resolves.toMatchObject({ status: "error" });
    expect(await getOrderByCode(ORDER_CODE)).toMatchObject({ needsAttention: true });
  });

  it("refuses an order that does not need attention, writing nothing", async () => {
    await expect(markHandled(IDLE, form({ orderCode: ORDER_CODE, text: "done" }))).resolves.toEqual({
      status: "error",
      message: "Đơn này không cần xử lý.",
    });
    expect(await listOrderNotes(ORDER_CODE)).toEqual([]);
  });
});
