import { beforeEach, describe, expect, it, vi } from "vitest";

import { saveSiteSettings } from "@/app/(admin)/admin/settings/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { updateSiteSettings } from "@/lib/db/settings-repository";
import { USER_ROLE } from "@/lib/db/types";

class RedirectError extends Error {}

vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/db/settings-repository", () => ({ updateSiteSettings: vi.fn() }));

const IDLE = { status: "idle" } as const;

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ id: "admin-1", email: null, name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
  vi.mocked(updateSiteSettings).mockResolvedValue();
});

describe("saveSiteSettings", () => {
  it.each([
    [{ sendUserPaymentEmail: "on", sendAdminPaymentMessage: "on" }, true, true],
    [{ sendUserPaymentEmail: "on" }, true, false],
    [{ sendAdminPaymentMessage: "on" }, false, true],
    [{}, false, false],
  ])("saves every switch, treating unchecked as off (%o)", async (fields, sendUserPaymentEmail, sendAdminPaymentMessage) => {
    await expect(saveSiteSettings(IDLE, form(fields))).resolves.toEqual({ status: "saved" });

    expect(updateSiteSettings).toHaveBeenCalledWith({ sendUserPaymentEmail, sendAdminPaymentMessage });
  });

  it("rejects an unexpected checkbox value without saving", async () => {
    await expect(saveSiteSettings(IDLE, form({ sendUserPaymentEmail: "true" }))).resolves.toEqual({
      status: "error",
      message: "Dữ liệu không hợp lệ.",
    });
    expect(updateSiteSettings).not.toHaveBeenCalled();
  });

  it("reports a failed save without details", async () => {
    vi.mocked(updateSiteSettings).mockRejectedValue(new Error("Firestore unavailable"));

    await expect(saveSiteSettings(IDLE, form({}))).resolves.toEqual({
      status: "error",
      message: "Không lưu được cài đặt. Vui lòng thử lại.",
    });
  });

  it("checks the admin role before anything else", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(saveSiteSettings(IDLE, form({ sendUserPaymentEmail: "on" }))).rejects.toThrow(RedirectError);
    expect(updateSiteSettings).not.toHaveBeenCalled();
  });
});
