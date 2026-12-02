import { Timestamp } from "firebase-admin/firestore";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createCheckoutOrder, previewPromoCode } from "@/app/(site)/(protected)/checkout/_lib/actions";
import { requireUser } from "@/lib/auth/guards";
import { placeOrder, quoteOrder, type OrderPrice } from "@/lib/checkout/place-order";
import { getProduct, type Product } from "@/lib/db/product-repository";
import { USER_ROLE } from "@/lib/db/types";
import { formatVnd } from "@/lib/format";
import { PROMO_REJECTION } from "@/lib/pricing";

class RedirectError extends Error {}

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new RedirectError(path);
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/db/product-repository", () => ({ getProduct: vi.fn() }));
vi.mock("@/lib/checkout/place-order", () => ({ placeOrder: vi.fn(), quoteOrder: vi.fn() }));

const IDLE = { status: "idle" } as const;
const now = Timestamp.now();
const PRODUCTS: Record<string, Product> = {
  basic: { code: "basic", name: "Gói cơ bản", description: "", price: 199_000, active: true, sortOrder: 10, createdAt: now, updatedAt: now },
  old: { code: "old", name: "Gói cũ", description: "", price: 99_000, active: false, sortOrder: 30, createdAt: now, updatedAt: now },
};
const PRICE: OrderPrice = { listPrice: 199_000, productDiscount: 0, promoCode: "WELCOME10", promoDiscount: 19_900, amount: 179_100 };

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1", email: "a@example.com", name: "An", role: USER_ROLE.USER, notificationsReadAt: null });
  vi.mocked(getProduct).mockImplementation(async (code) => PRODUCTS[code] ?? null);
  vi.mocked(placeOrder).mockResolvedValue({ outcome: "created", orderCode: "DH00000001", price: PRICE });
  vi.mocked(quoteOrder).mockResolvedValue({ ok: true, price: PRICE });
});

describe("createCheckoutOrder", () => {
  it("places the order for the session user with the normalized code and opens its payment page", async () => {
    // Extra fields are ignored: user and amount never come from the client
    await expect(
      createCheckoutOrder(IDLE, form({ productCode: "basic", promoCode: " welcome10 ", userId: "someone-else", amount: "1" })),
    ).rejects.toThrow(RedirectError);

    expect(placeOrder).toHaveBeenCalledWith({
      userId: "user-1",
      product: PRODUCTS.basic,
      promoCode: "WELCOME10",
      now: expect.any(Date),
    });
    expect(redirect).toHaveBeenCalledWith("/payment/DH00000001");
  });

  it("places an order without a code when none is given", async () => {
    await expect(createCheckoutOrder(IDLE, form({ productCode: "basic" }))).rejects.toThrow(RedirectError);

    expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({ promoCode: null }));
  });

  it("reports a code that no longer applies instead of placing the order", async () => {
    vi.mocked(placeOrder).mockResolvedValue({
      outcome: "promo_rejected",
      refusal: { ok: false, reason: PROMO_REJECTION.EXHAUSTED },
    });

    await expect(createCheckoutOrder(IDLE, form({ productCode: "basic", promoCode: "LIMITED2" }))).resolves.toEqual({
      status: "error",
      message: "Mã khuyến mãi đã hết lượt sử dụng.",
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it.each([
    ["an unknown product", form({ productCode: "free" })],
    ["a hidden product", form({ productCode: "old" })],
    ["no product", form({})],
  ])("rejects %s without placing an order", async (_, data) => {
    await expect(createCheckoutOrder(IDLE, data)).resolves.toEqual({ status: "error", message: "Gói này hiện không bán." });
    expect(placeOrder).not.toHaveBeenCalled();
  });

  it("checks the session before anything else", async () => {
    vi.mocked(requireUser).mockRejectedValue(new RedirectError("/"));

    await expect(createCheckoutOrder(IDLE, form({ productCode: "basic" }))).rejects.toThrow(RedirectError);
    expect(placeOrder).not.toHaveBeenCalled();
  });
});

describe("previewPromoCode", () => {
  it("quotes the order with the normalized code", async () => {
    await expect(previewPromoCode(IDLE, form({ productCode: "basic", promoCode: "welcome10" }))).resolves.toEqual({
      status: "applied",
      code: "WELCOME10",
      price: PRICE,
    });
    expect(quoteOrder).toHaveBeenCalledWith({
      userId: "user-1",
      product: PRODUCTS.basic,
      promoCode: "WELCOME10",
      now: expect.any(Date),
    });
  });

  it("clears the code when the box is empty", async () => {
    await expect(previewPromoCode(IDLE, form({ productCode: "basic", promoCode: "  " }))).resolves.toEqual(IDLE);
    expect(quoteOrder).not.toHaveBeenCalled();
  });

  it("explains why a code does not apply and keeps what was typed", async () => {
    vi.mocked(quoteOrder).mockResolvedValue({ ok: false, reason: PROMO_REJECTION.PRODUCT });

    await expect(previewPromoCode(IDLE, form({ productCode: "basic", promoCode: "proonly" }))).resolves.toEqual({
      status: "error",
      message: "Mã khuyến mãi không áp dụng cho gói này.",
      code: "PROONLY",
    });
  });

  it("names the code's minimum order value", async () => {
    vi.mocked(quoteOrder).mockResolvedValue({ ok: false, reason: PROMO_REJECTION.MIN_ORDER, minOrderAmount: 200_000 });

    await expect(previewPromoCode(IDLE, form({ productCode: "basic", promoCode: "SAVE50K" }))).resolves.toMatchObject({
      message: `Đơn hàng chưa đạt giá trị tối thiểu (${formatVnd(200_000)}) để dùng mã này.`,
    });
  });

  it("does not reveal the internal minimum amount", async () => {
    vi.mocked(quoteOrder).mockResolvedValue({ ok: false, reason: PROMO_REJECTION.BELOW_MINIMUM });

    await expect(previewPromoCode(IDLE, form({ productCode: "basic", promoCode: "TOOMUCH" }))).resolves.toMatchObject({
      message: "Mã khuyến mãi không áp dụng được cho đơn này.",
    });
  });

  it("does not quote a hidden product", async () => {
    await expect(previewPromoCode(IDLE, form({ productCode: "old", promoCode: "WELCOME10" }))).resolves.toMatchObject({
      status: "error",
    });
    expect(quoteOrder).not.toHaveBeenCalled();
  });

  it("checks the session before anything else", async () => {
    vi.mocked(requireUser).mockRejectedValue(new RedirectError("/"));

    await expect(previewPromoCode(IDLE, form({ productCode: "basic", promoCode: "X" }))).rejects.toThrow(RedirectError);
    expect(quoteOrder).not.toHaveBeenCalled();
  });
});
