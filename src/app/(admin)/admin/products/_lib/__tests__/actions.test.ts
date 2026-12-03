import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createProductAction,
  setProductActiveAction,
  updateProductAction,
} from "@/app/(admin)/admin/products/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { getMediaByIds, type Media } from "@/lib/db/media-repository";
import { createProduct, updateProduct } from "@/lib/db/product-repository";
import { USER_ROLE } from "@/lib/db/types";

class RedirectError extends Error {}

vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new RedirectError(path);
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
// The real module is a "use cache" function; the actions only need its tag
vi.mock("@/lib/products", () => ({ PRODUCTS_CACHE_TAG: "products" }));
vi.mock("@/lib/db/media-repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/media-repository")>();
  return { isValidMediaId: actual.isValidMediaId, getMediaByIds: vi.fn() };
});
vi.mock("@/lib/db/product-repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/product-repository")>();
  return { isValidProductCode: actual.isValidProductCode, createProduct: vi.fn(), updateProduct: vi.fn() };
});

const IDLE = { status: "idle" } as const;

const VALID = {
  code: "goi-moi",
  name: "  Gói mới  ",
  description: "Mô tả",
  price: "199.000",
  sortOrder: "30",
  active: "on",
};

function form(fields: Record<string, string>, imageIds: string[] = []) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  for (const id of imageIds) data.append("imageIds", id);
  return data;
}

const IMAGE_A = "AAAAAAAAAAAAAAAAAAAA";
const IMAGE_B = "BBBBBBBBBBBBBBBBBBBB";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ id: "admin-1", email: null, name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
  vi.mocked(createProduct).mockResolvedValue("created");
  vi.mocked(updateProduct).mockResolvedValue("updated");
  // Every asked-for media exists
  vi.mocked(getMediaByIds).mockImplementation(async (ids) => ids.map((id) => ({ id }) as Media));
});

describe("createProductAction", () => {
  it("creates the product, expires the home page cache and opens the list", async () => {
    await expect(createProductAction(IDLE, form(VALID))).rejects.toThrow(RedirectError);

    expect(createProduct).toHaveBeenCalledWith("goi-moi", {
      name: "Gói mới",
      description: "Mô tả",
      price: 199_000,
      sortOrder: 30,
      active: true,
      discount: null,
      imageIds: [],
    });
    expect(updateTag).toHaveBeenCalledWith("products");
    expect(redirect).toHaveBeenCalledWith("/admin/products");
  });

  it("treats an unchecked box as hidden and accepts other price separators", async () => {
    const rest: Record<string, string> = { ...VALID };
    delete rest.active;
    await expect(createProductAction(IDLE, form({ ...rest, price: "1,500 000" }))).rejects.toThrow(RedirectError);

    expect(createProduct).toHaveBeenCalledWith("goi-moi", expect.objectContaining({ price: 1_500_000, active: false }));
  });

  it.each([
    ["an uppercase code", { code: "Goi-Moi" }, /Code chỉ gồm/],
    ["a code with a slash", { code: "a/b" }, /Code chỉ gồm/],
    ["the reserved code new", { code: "new" }, /dành riêng/],
    ["an empty name", { name: "   " }, /Nhập tên gói/],
    ["a price below the minimum", { price: "9.999" }, /Giá phải từ/],
    ["a negative price", { price: "-10000" }, /số nguyên/],
    ["a decimal price", { price: "10000.5" }, /số nguyên/],
    ["a decimal price with a comma", { price: "10.000,5" }, /số nguyên/],
    ["misplaced separators", { price: "19.90.00" }, /số nguyên/],
    ["a non-numeric price", { price: "abc" }, /số nguyên/],
    ["a negative sort order", { sortOrder: "-1" }, /Thứ tự/],
  ])("rejects %s and keeps the input", async (_, override, message) => {
    const fields = { ...VALID, ...override };

    const state = await createProductAction(IDLE, form(fields));

    expect(state).toMatchObject({ status: "error", message: expect.stringMatching(message) });
    expect(state).toMatchObject({ values: { code: fields.code, name: fields.name, price: fields.price, active: true } });
    expect(createProduct).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("reports a taken code without expiring the cache", async () => {
    vi.mocked(createProduct).mockResolvedValue("already_exists");

    await expect(createProductAction(IDLE, form(VALID))).resolves.toMatchObject({
      status: "error",
      message: expect.stringContaining("goi-moi"),
    });
    expect(updateTag).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("reports a failed write", async () => {
    vi.mocked(createProduct).mockRejectedValue(new Error("boom"));

    await expect(createProductAction(IDLE, form(VALID))).resolves.toMatchObject({ status: "error" });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(createProductAction(IDLE, form(VALID))).rejects.toThrow(RedirectError);
    expect(createProduct).not.toHaveBeenCalled();
  });
});

describe("updateProductAction", () => {
  it("saves the editable fields of the product named by the form and expires the cache", async () => {
    await expect(updateProductAction(IDLE, form({ ...VALID, code: "basic" }))).resolves.toMatchObject({
      status: "saved",
    });

    // The code only identifies the product: it is never part of the written fields
    expect(updateProduct).toHaveBeenCalledWith("basic", {
      name: "Gói mới",
      description: "Mô tả",
      price: 199_000,
      sortOrder: 30,
      active: true,
      discount: null,
      imageIds: [],
    });
    expect(updateTag).toHaveBeenCalledWith("products");
    expect(refresh).toHaveBeenCalled();
  });

  it("reports a missing product", async () => {
    vi.mocked(updateProduct).mockResolvedValue("not_found");

    await expect(updateProductAction(IDLE, form({ ...VALID, code: "gone" }))).resolves.toMatchObject({
      status: "error",
      message: "Không tìm thấy gói.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("rejects invalid fields without saving", async () => {
    await expect(updateProductAction(IDLE, form({ ...VALID, price: "5000" }))).resolves.toMatchObject({
      status: "error",
    });
    expect(updateProduct).not.toHaveBeenCalled();
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(updateProductAction(IDLE, form(VALID))).rejects.toThrow(RedirectError);
    expect(updateProduct).not.toHaveBeenCalled();
  });
});

describe("setProductActiveAction", () => {
  it.each([
    ["false", false],
    ["true", true],
  ])("sets active to %s and expires the cache", async (value, active) => {
    await setProductActiveAction(form({ code: "basic", active: value }));

    expect(updateProduct).toHaveBeenCalledWith("basic", { active });
    expect(updateTag).toHaveBeenCalledWith("products");
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ["an invalid code", { code: "a/b", active: "false" }],
    ["an unexpected value", { code: "basic", active: "yes" }],
  ])("rejects %s without writing", async (_, fields) => {
    await expect(setProductActiveAction(form(fields))).rejects.toThrow();
    expect(updateProduct).not.toHaveBeenCalled();
  });

  it("fails for a missing product", async () => {
    vi.mocked(updateProduct).mockResolvedValue("not_found");

    await expect(setProductActiveAction(form({ code: "gone", active: "false" }))).rejects.toThrow(/not found/);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("checks for an admin before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(setProductActiveAction(form({ code: "basic", active: "false" }))).rejects.toThrow(RedirectError);
    expect(updateProduct).not.toHaveBeenCalled();
  });
});

describe("product discount fields", () => {
  const WITH_DISCOUNT = { ...VALID, price: "200000", discountType: "percent", discountValue: "20" };

  it("saves a percentage discount with its window read as Vietnam time", async () => {
    await expect(
      createProductAction(
        IDLE,
        form({ ...WITH_DISCOUNT, discountStartsAt: "2026-12-01T09:00", discountEndsAt: "2026-12-31T23:59" }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(createProduct).toHaveBeenCalledWith("goi-moi", expect.objectContaining({
      price: 200_000,
      discount: {
        type: "percent",
        value: 20,
        startsAt: new Date("2026-12-01T02:00:00Z"),
        // The end bound covers its whole minute
        endsAt: new Date("2026-12-31T16:59:59.999Z"),
      },
    }));
  });

  it("saves a fixed discount without a window, accepting thousands separators", async () => {
    await expect(
      updateProductAction(IDLE, form({ ...WITH_DISCOUNT, code: "basic", discountType: "fixed", discountValue: "50.000" })),
    ).resolves.toMatchObject({ status: "saved" });

    expect(updateProduct).toHaveBeenCalledWith("basic", expect.objectContaining({
      discount: { type: "fixed", value: 50_000, startsAt: null, endsAt: null },
    }));
  });

  it("clears the discount when the type is empty, ignoring leftover fields", async () => {
    await updateProductAction(IDLE, form({ ...WITH_DISCOUNT, code: "basic", discountType: "", discountValue: "abc" }));

    expect(updateProduct).toHaveBeenCalledWith("basic", expect.objectContaining({ discount: null }));
  });

  it.each([
    ["an unknown type", { discountType: "free" }, /Loại giảm giá/],
    ["a zero percentage", { discountValue: "0" }, /từ 1 đến 99/],
    ["a 100% discount", { discountValue: "100" }, /từ 1 đến 99/],
    ["a decimal percentage", { discountValue: "12.5" }, /từ 1 đến 99/],
    ["a missing value", { discountValue: "" }, /từ 1 đến 99/],
    ["a zero amount", { discountType: "fixed", discountValue: "0" }, /số nguyên dương/],
    ["a percentage leaving less than the minimum", { price: "10.500", discountValue: "5" }, /Giá sau giảm phải từ/],
    ["an amount leaving less than the minimum", { discountType: "fixed", discountValue: "190.001" }, /Giá sau giảm phải từ/],
    ["an invalid start", { discountStartsAt: "2026-02-30T10:00" }, /bắt đầu giảm giá không hợp lệ/],
    ["an end before the start", { discountStartsAt: "2026-12-02T10:00", discountEndsAt: "2026-12-02T09:00" }, /phải sau/],
    ["an end equal to the start", { discountStartsAt: "2026-12-02T10:00", discountEndsAt: "2026-12-02T10:00" }, /phải sau/],
  ])("rejects %s and keeps the input", async (_, override, message) => {
    const fields = { ...WITH_DISCOUNT, ...override };

    const state = await createProductAction(IDLE, form(fields));

    expect(state).toMatchObject({
      status: "error",
      message: expect.stringMatching(message),
      values: { discountType: fields.discountType, discountValue: fields.discountValue },
    });
    expect(createProduct).not.toHaveBeenCalled();
  });

  it("allows a discount that leaves exactly the minimum", async () => {
    await expect(
      createProductAction(IDLE, form({ ...WITH_DISCOUNT, discountType: "fixed", discountValue: "190.000" })),
    ).rejects.toThrow(RedirectError);
    expect(createProduct).toHaveBeenCalled();
  });
});

describe("product images", () => {
  it("saves the chosen images in their order", async () => {
    await expect(createProductAction(IDLE, form(VALID, [IMAGE_B, IMAGE_A]))).rejects.toThrow(RedirectError);

    expect(getMediaByIds).toHaveBeenCalledWith([IMAGE_B, IMAGE_A]);
    expect(createProduct).toHaveBeenCalledWith("goi-moi", expect.objectContaining({ imageIds: [IMAGE_B, IMAGE_A] }));
  });

  it.each([
    ["an invalid id", ["../x"], /không hợp lệ/],
    ["the same image twice", [IMAGE_A, IMAGE_A], /hai lần/],
    ["too many images", Array.from({ length: 9 }, (_, i) => `${"C".repeat(19)}${i}`), /tối đa 8 ảnh/],
  ])("rejects %s and keeps the choice", async (_, imageIds, message) => {
    await expect(updateProductAction(IDLE, form({ ...VALID, code: "basic" }, imageIds))).resolves.toMatchObject({
      status: "error",
      message: expect.stringMatching(message),
      values: { imageIds },
    });
    expect(updateProduct).not.toHaveBeenCalled();
  });

  it("rejects an image deleted from the library meanwhile", async () => {
    vi.mocked(getMediaByIds).mockResolvedValue([{ id: IMAGE_A } as Media]);

    await expect(updateProductAction(IDLE, form({ ...VALID, code: "basic" }, [IMAGE_A, IMAGE_B]))).resolves.toMatchObject({
      status: "error",
      message: expect.stringMatching(/đã bị xoá/),
    });
    expect(updateProduct).not.toHaveBeenCalled();
  });
});
