import { refresh, updateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { saveAnnouncementAction } from "@/app/(admin)/admin/content/announcement/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { saveAnnouncement } from "@/lib/db/announcement-repository";
import { USER_ROLE } from "@/lib/db/types";

vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
// The real module is a "use cache" function; the action only needs the tag
vi.mock("@/lib/announcement", () => ({ ANNOUNCEMENT_CACHE_TAG: "announcement" }));
vi.mock("@/lib/db/announcement-repository", () => ({ saveAnnouncement: vi.fn() }));

const IDLE = { status: "idle" } as const;
const VALID = {
  message: "  Giảm 20%\n cuối tuần  ",
  linkUrl: " /khuyen-mai ",
  linkLabel: " Xem ngay ",
  enabled: "on",
  color: "blue",
  startsAt: "2026-12-01T00:00",
  endsAt: "2026-12-31T23:59",
};

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ id: "admin-1", email: null, name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
});

describe("saveAnnouncementAction", () => {
  it("saves normalized fields in Vietnam time and expires the cache", async () => {
    await expect(saveAnnouncementAction(IDLE, form(VALID))).resolves.toMatchObject({ status: "saved" });

    expect(saveAnnouncement).toHaveBeenCalledWith({
      message: "Giảm 20% cuối tuần",
      linkUrl: "/khuyen-mai",
      linkLabel: "Xem ngay",
      enabled: true,
      color: "blue",
      startsAt: new Date("2026-11-30T17:00:00.000Z"),
      // The end covers its whole minute
      endsAt: new Date("2026-12-31T16:59:59.999Z"),
    });
    expect(updateTag).toHaveBeenCalledWith("announcement");
    expect(refresh).toHaveBeenCalled();
  });

  it("stores empty optional fields as null and drops a label without a link", async () => {
    const fields: Record<string, string> = { ...VALID, linkUrl: "", startsAt: "", endsAt: "" };
    // An unchecked checkbox is left out of the form data
    delete fields.enabled;
    await saveAnnouncementAction(IDLE, form(fields));
    expect(saveAnnouncement).toHaveBeenCalledWith({
      message: "Giảm 20% cuối tuần",
      linkUrl: null,
      linkLabel: null,
      enabled: false,
      color: "blue",
      startsAt: null,
      endsAt: null,
    });
  });

  it("checks access first", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new Error("forbidden"));
    await expect(saveAnnouncementAction(IDLE, form(VALID))).rejects.toThrow("forbidden");
    expect(saveAnnouncement).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty message", { message: " \n " }, "Nhập nội dung thông báo."],
    ["a long message", { message: "a".repeat(201) }, "Nội dung tối đa 200 ký tự."],
    ["mailto:", { linkUrl: "mailto:a@example.com" }, "Link phải bắt đầu bằng http://, https:// hoặc /."],
    ["a protocol-relative link", { linkUrl: "//evil.com" }, "Link phải bắt đầu bằng http://, https:// hoặc /."],
    ["a long link label", { linkLabel: "a".repeat(31) }, "Chữ trên link tối đa 30 ký tự."],
    ["an unknown color", { color: "pink" }, "Màu nền không hợp lệ."],
    ["an invalid start", { startsAt: "2026-02-30T00:00" }, "Thời điểm bắt đầu không hợp lệ."],
    ["an end before the start", { endsAt: "2026-11-30T23:59" }, "Thời điểm kết thúc phải sau thời điểm bắt đầu."],
  ])("rejects %s and keeps the input", async (_name, patch, message) => {
    const values = { ...VALID, ...patch };
    const result = await saveAnnouncementAction(IDLE, form(values));
    expect(result).toEqual({ status: "error", message, values: { ...values, enabled: true } });
    expect(saveAnnouncement).not.toHaveBeenCalled();
  });

  it("reports a failed save without expiring the cache", async () => {
    vi.mocked(saveAnnouncement).mockRejectedValue(new Error("down"));
    await expect(saveAnnouncementAction(IDLE, form(VALID))).resolves.toMatchObject({
      status: "error",
      message: "Không lưu được thông báo. Vui lòng thử lại.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });
});
