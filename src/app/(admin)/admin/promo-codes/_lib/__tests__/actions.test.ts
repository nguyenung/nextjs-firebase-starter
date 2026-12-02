import { Timestamp } from "firebase-admin/firestore";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createPromoCodeAction,
  setPromoCodeActiveAction,
  updatePromoCodeAction,
} from "@/app/(admin)/admin/promo-codes/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { listProducts, type Product } from "@/lib/db/product-repository";
import { createPromoCode, updatePromoCode } from "@/lib/db/promo-code-repository";
import { USER_ROLE } from "@/lib/db/types";

class RedirectError extends Error {}

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new RedirectError(path);
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/db/product-repository", () => ({ listProducts: vi.fn() }));
vi.mock("@/lib/db/promo-code-repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/promo-code-repository")>();
  return { isValidPromoCode: actual.isValidPromoCode, createPromoCode: vi.fn(), updatePromoCode: vi.fn() };
});

const IDLE = { status: "idle" } as const;
const now = Timestamp.now();
const product = (code: string): Product => ({
  code,
  name: code,
  description: "",
  price: 199_000,
  active: true,
  sortOrder: 0,
  createdAt: now,
  updatedAt: now,
});

const VALID = {
  code: " tet2027 ",
  type: "percent",
  value: "10",
  maxDiscount: "50.000",
  minOrderAmount: "",
  startsAt: "",
  endsAt: "",
  maxRedemptions: "",
  perUserLimit: "",
  active: "on",
};

function form(fields: Record<string, string>, productCodes: string[] = []) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  for (const code of productCodes) data.append("productCodes", code);
  return data;
}

const NO_LIMITS = {
  minOrderAmount: null,
  productCodes: null,
  startsAt: null,
  endsAt: null,
  maxRedemptions: null,
  perUserLimit: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ id: "admin-1", email: null, name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
  vi.mocked(listProducts).mockResolvedValue([product("basic"), product("pro")]);
  vi.mocked(createPromoCode).mockResolvedValue("created");
  vi.mocked(updatePromoCode).mockResolvedValue("updated");
});

describe("createPromoCodeAction", () => {
  it("creates the code uppercase and opens the list", async () => {
    await expect(createPromoCodeAction(IDLE, form(VALID))).rejects.toThrow(RedirectError);

    expect(createPromoCode).toHaveBeenCalledWith("TET2027", {
      type: "percent",
      value: 10,
      maxDiscount: 50_000,
      ...NO_LIMITS,
      active: true,
    });
    expect(redirect).toHaveBeenCalledWith("/admin/promo-codes");
  });

  it("saves every condition, reading dates as Vietnam time", async () => {
    await expect(
      createPromoCodeAction(
        IDLE,
        form(
          {
            ...VALID,
            type: "fixed",
            value: "50.000",
            minOrderAmount: "200000",
            startsAt: "2026-12-20T00:00",
            endsAt: "2027-01-31T23:59",
            maxRedemptions: "100",
            perUserLimit: "1",
          },
          ["pro", "basic", "pro"],
        ),
      ),
    ).rejects.toThrow(RedirectError);

    expect(createPromoCode).toHaveBeenCalledWith("TET2027", {
      type: "fixed",
      value: 50_000,
      // A cap only applies to percentages
      maxDiscount: null,
      minOrderAmount: 200_000,
      productCodes: ["basic", "pro"],
      startsAt: new Date("2026-12-19T17:00:00Z"),
      // The end bound covers its whole minute: "23:59" is through the end of the day
      endsAt: new Date("2027-01-31T16:59:59.999Z"),
      maxRedemptions: 100,
      perUserLimit: 1,
      active: true,
    });
  });

  it.each([
    ["a code too short", { code: "ab" }, /3–32 ký tự/],
    ["a code with spaces inside", { code: "TET 2027" }, /3–32 ký tự/],
    ["an unknown type", { type: "free" }, /Loại giảm giá/],
    ["a 0% discount", { value: "0" }, /từ 1 đến 99/],
    ["a 100% discount", { value: "100" }, /từ 1 đến 99/],
    ["a decimal value", { value: "10.5" }, /từ 1 đến 99/],
    ["a zero amount", { type: "fixed", value: "0" }, /số nguyên dương/],
    ["a zero cap", { maxDiscount: "0" }, /Mức giảm tối đa/],
    ["a negative minimum", { minOrderAmount: "-1" }, /Giá trị đơn tối thiểu/],
    ["a zero total limit", { maxRedemptions: "0" }, /Tổng số lượt/],
    ["a zero per-user limit", { perUserLimit: "0" }, /mỗi người/],
    ["an invalid start", { startsAt: "2026-02-30T10:00" }, /bắt đầu không hợp lệ/],
    ["an end before the start", { startsAt: "2026-12-20T10:00", endsAt: "2026-12-20T09:00" }, /phải sau/],
  ])("rejects %s and keeps the input", async (_, override, message) => {
    const fields = { ...VALID, ...override };

    const state = await createPromoCodeAction(IDLE, form(fields));

    expect(state).toMatchObject({
      status: "error",
      message: expect.stringMatching(message),
      values: { code: fields.code, type: fields.type, value: fields.value },
    });
    expect(createPromoCode).not.toHaveBeenCalled();
  });

  it("rejects a product that does not exist", async () => {
    await expect(createPromoCodeAction(IDLE, form(VALID, ["pro", "free"]))).resolves.toMatchObject({
      status: "error",
      message: expect.stringMatching(/không tồn tại/),
      values: { productCodes: ["pro", "free"] },
    });
    expect(createPromoCode).not.toHaveBeenCalled();
  });

  it("reports a taken code", async () => {
    vi.mocked(createPromoCode).mockResolvedValue("already_exists");

    await expect(createPromoCodeAction(IDLE, form(VALID))).resolves.toMatchObject({
      status: "error",
      message: "Mã TET2027 đã tồn tại.",
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("reports a failed write", async () => {
    vi.mocked(createPromoCode).mockRejectedValue(new Error("boom"));

    await expect(createPromoCodeAction(IDLE, form(VALID))).resolves.toMatchObject({ status: "error" });
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(createPromoCodeAction(IDLE, form(VALID))).rejects.toThrow(RedirectError);
    expect(createPromoCode).not.toHaveBeenCalled();
  });
});

describe("updatePromoCodeAction", () => {
  it("saves the terms of the code named by the form, never the code or its count", async () => {
    await expect(updatePromoCodeAction(IDLE, form({ ...VALID, code: "WELCOME10" }))).resolves.toMatchObject({
      status: "saved",
    });

    expect(updatePromoCode).toHaveBeenCalledWith("WELCOME10", {
      type: "percent",
      value: 10,
      maxDiscount: 50_000,
      ...NO_LIMITS,
      active: true,
    });
    expect(Object.keys(vi.mocked(updatePromoCode).mock.calls[0][1])).not.toContain("redemptionCount");
    expect(refresh).toHaveBeenCalled();
  });

  it("reports a missing code", async () => {
    vi.mocked(updatePromoCode).mockResolvedValue("not_found");

    await expect(updatePromoCodeAction(IDLE, form({ ...VALID, code: "GONE" }))).resolves.toMatchObject({
      status: "error",
      message: "Không tìm thấy mã.",
    });
  });

  it("rejects invalid terms without saving", async () => {
    await expect(updatePromoCodeAction(IDLE, form({ ...VALID, code: "WELCOME10", value: "" }))).resolves.toMatchObject({
      status: "error",
    });
    expect(updatePromoCode).not.toHaveBeenCalled();
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(updatePromoCodeAction(IDLE, form(VALID))).rejects.toThrow(RedirectError);
    expect(updatePromoCode).not.toHaveBeenCalled();
  });
});

describe("setPromoCodeActiveAction", () => {
  it.each([
    ["false", false],
    ["true", true],
  ])("sets active to %s", async (value, active) => {
    await setPromoCodeActiveAction(form({ code: "WELCOME10", active: value }));

    expect(updatePromoCode).toHaveBeenCalledWith("WELCOME10", { active });
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ["an invalid code", { code: "a/b", active: "false" }],
    ["an unexpected value", { code: "WELCOME10", active: "yes" }],
  ])("rejects %s without writing", async (_, fields) => {
    await expect(setPromoCodeActiveAction(form(fields))).rejects.toThrow();
    expect(updatePromoCode).not.toHaveBeenCalled();
  });

  it("fails for a missing code", async () => {
    vi.mocked(updatePromoCode).mockResolvedValue("not_found");

    await expect(setPromoCodeActiveAction(form({ code: "GONE", active: "false" }))).rejects.toThrow(/not found/);
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(setPromoCodeActiveAction(form({ code: "WELCOME10", active: "false" }))).rejects.toThrow(RedirectError);
    expect(updatePromoCode).not.toHaveBeenCalled();
  });
});
