import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { markNotificationsRead } from "@/app/(admin)/admin/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { USER_ROLE } from "@/lib/db/types";
import { setNotificationsReadAt } from "@/lib/db/user-repository";

class RedirectError extends Error {}

vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/db/user-repository", () => ({ setNotificationsReadAt: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireAdmin).mockResolvedValue({
    id: "admin-1",
    email: null,
    name: null,
    role: USER_ROLE.ADMIN,
    notificationsReadAt: null,
  });
});

describe("markNotificationsRead", () => {
  it("moves the current admin's marker to now and returns it", async () => {
    const before = Date.now();

    const marker = await markNotificationsRead();

    expect(marker).toBeGreaterThanOrEqual(before);
    expect(setNotificationsReadAt).toHaveBeenCalledWith("admin-1", Timestamp.fromMillis(marker));
  });

  it("checks the admin role before writing", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new RedirectError("/"));

    await expect(markNotificationsRead()).rejects.toThrow(RedirectError);
    expect(setNotificationsReadAt).not.toHaveBeenCalled();
  });
});
