import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createCheckoutOrder } from "@/app/(site)/(protected)/checkout/_lib/actions";
import { requireUser } from "@/lib/auth/guards";
import { createOrder } from "@/lib/db/order-repository";
import { USER_ROLE } from "@/lib/db/types";
import { generateOrderCode } from "@/lib/payments/order-code";

class RedirectError extends Error {}

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new RedirectError(path);
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/db/order-repository", () => ({ createOrder: vi.fn() }));
vi.mock("@/lib/payments/order-code", () => ({ generateOrderCode: vi.fn() }));

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1", email: "a@example.com", name: "An", role: USER_ROLE.USER, notificationsReadAt: null });
  // clearAllMocks keeps unused once-values queued from the previous test
  vi.mocked(generateOrderCode).mockReset().mockReturnValueOnce("DH00000001").mockReturnValueOnce("DH00000002");
  vi.mocked(createOrder).mockResolvedValue("created");
});

describe("createCheckoutOrder", () => {
  it("creates a pending order priced from the product config and opens its payment page", async () => {
    // The form's extra fields are ignored: user and amount never come from the client
    await expect(
      createCheckoutOrder(form({ productCode: "basic", userId: "someone-else", amount: "1" })),
    ).rejects.toThrow(RedirectError);

    expect(createOrder).toHaveBeenCalledWith({
      orderCode: "DH00000001",
      userId: "user-1",
      productCode: "basic",
      amount: 199_000,
    });
    expect(redirect).toHaveBeenCalledWith("/payment/DH00000001");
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
