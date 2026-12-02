import { Timestamp } from "firebase-admin/firestore";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createCheckoutOrder } from "@/app/(site)/(protected)/checkout/_lib/actions";
import { requireUser } from "@/lib/auth/guards";
import { createOrder } from "@/lib/db/order-repository";
import { getProduct, type Product } from "@/lib/db/product-repository";
import { DISCOUNT_TYPE, USER_ROLE } from "@/lib/db/types";
import { generateOrderCode } from "@/lib/payments/order-code";

class RedirectError extends Error {}

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new RedirectError(path);
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/db/order-repository", () => ({ createOrder: vi.fn() }));
vi.mock("@/lib/db/product-repository", () => ({ getProduct: vi.fn() }));
vi.mock("@/lib/payments/order-code", () => ({ generateOrderCode: vi.fn() }));

const now = Timestamp.now();
const PRODUCTS: Record<string, Product> = {
  basic: { code: "basic", name: "Gói cơ bản", description: "", price: 199_000, active: true, sortOrder: 10, createdAt: now, updatedAt: now },
  pro: { code: "pro", name: "Gói nâng cao", description: "", price: 499_000, active: true, sortOrder: 20, createdAt: now, updatedAt: now },
  old: { code: "old", name: "Gói cũ", description: "", price: 99_000, active: false, sortOrder: 30, createdAt: now, updatedAt: now },
};

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1", email: "a@example.com", name: "An", role: USER_ROLE.USER, notificationsReadAt: null });
  // clearAllMocks keeps unused once-values queued from the previous test
  vi.mocked(generateOrderCode).mockReset().mockReturnValueOnce("DH00000001").mockReturnValueOnce("DH00000002");
  vi.mocked(createOrder).mockResolvedValue("created");
  vi.mocked(getProduct).mockImplementation(async (code) => PRODUCTS[code] ?? null);
});

describe("createCheckoutOrder", () => {
  it("creates a pending order priced from the stored product and opens its payment page", async () => {
    // The form's extra fields are ignored: user and amount never come from the client
    await expect(
      createCheckoutOrder(form({ productCode: "basic", userId: "someone-else", amount: "1" })),
    ).rejects.toThrow(RedirectError);

    expect(createOrder).toHaveBeenCalledWith({
      orderCode: "DH00000001",
      userId: "user-1",
      productCode: "basic",
      productName: "Gói cơ bản",
      listPrice: 199_000,
      productDiscount: 0,
      amount: 199_000,
    });
    expect(redirect).toHaveBeenCalledWith("/payment/DH00000001");
  });

  it("charges the discounted price in effect now and records how it was made up", async () => {
    vi.setSystemTime(new Date("2026-12-10T00:00:00Z"));
    vi.mocked(getProduct).mockResolvedValue({
      ...PRODUCTS.pro,
      discount: {
        type: DISCOUNT_TYPE.PERCENT,
        value: 20,
        startsAt: Timestamp.fromDate(new Date("2026-12-01T00:00:00Z")),
        endsAt: Timestamp.fromDate(new Date("2026-12-31T00:00:00Z")),
      },
    });

    await expect(createCheckoutOrder(form({ productCode: "pro" }))).rejects.toThrow(RedirectError);

    expect(createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ productCode: "pro", listPrice: 499_000, productDiscount: 99_800, amount: 399_200 }),
    );
  });

  it("charges the list price once the discount has ended", async () => {
    vi.setSystemTime(new Date("2026-12-31T00:00:00Z"));
    vi.mocked(getProduct).mockResolvedValue({
      ...PRODUCTS.pro,
      discount: {
        type: DISCOUNT_TYPE.FIXED,
        value: 100_000,
        startsAt: null,
        endsAt: Timestamp.fromDate(new Date("2026-12-31T00:00:00Z")),
      },
    });

    await expect(createCheckoutOrder(form({ productCode: "pro" }))).rejects.toThrow(RedirectError);

    expect(createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ listPrice: 499_000, productDiscount: 0, amount: 499_000 }),
    );
  });

  it("retries with a new code when the code is taken", async () => {
    vi.mocked(createOrder).mockResolvedValueOnce("already_exists");

    await expect(createCheckoutOrder(form({ productCode: "pro" }))).rejects.toThrow(RedirectError);

    expect(createOrder).toHaveBeenCalledTimes(2);
    expect(redirect).toHaveBeenCalledWith("/payment/DH00000002");
  });

  it("gives up after 5 taken codes", async () => {
    vi.mocked(generateOrderCode).mockReturnValue("DH00000003");
    vi.mocked(createOrder).mockResolvedValue("already_exists");

    await expect(createCheckoutOrder(form({ productCode: "basic" }))).rejects.toThrow(/free order code/);
    expect(createOrder).toHaveBeenCalledTimes(5);
    expect(redirect).not.toHaveBeenCalled();
  });

  it.each([
    ["an unknown product", form({ productCode: "free" })],
    ["a hidden product", form({ productCode: "old" })],
    ["no product", form({})],
  ])("rejects %s without creating an order", async (_, data) => {
    await expect(createCheckoutOrder(data)).rejects.toThrow("Unknown product");
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("checks the session before anything else", async () => {
    vi.mocked(requireUser).mockRejectedValue(new RedirectError("/"));

    await expect(createCheckoutOrder(form({ productCode: "basic" }))).rejects.toThrow(RedirectError);
    expect(createOrder).not.toHaveBeenCalled();
  });
});
