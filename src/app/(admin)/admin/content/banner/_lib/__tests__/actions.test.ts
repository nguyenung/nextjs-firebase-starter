import { refresh, updateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { saveHomeBannerAction } from "@/app/(admin)/admin/content/banner/_lib/actions";
import { requireAdmin } from "@/lib/auth/guards";
import { saveHomeBanner } from "@/lib/db/home-banner-repository";
import { getMediaByIds, type Media } from "@/lib/db/media-repository";
import { MAX_BANNER_SLIDES, USER_ROLE } from "@/lib/db/types";

vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: vi.fn() }));
// The real module is a "use cache" function; the action only needs the tag
vi.mock("@/lib/home-banner", () => ({ HOME_BANNER_CACHE_TAG: "homeBanner" }));
vi.mock("@/lib/db/home-banner-repository", () => ({ saveHomeBanner: vi.fn() }));
vi.mock("@/lib/db/media-repository", () => ({ getMediaByIds: vi.fn() }));

const MEDIA_A = "a".repeat(20);
const MEDIA_B = "b".repeat(20);
const SLIDE = {
  mediaId: MEDIA_A,
  title: "  Sale cuối năm ",
  description: " Giảm đến 50% ",
  linkUrl: " /khuyen-mai ",
  linkLabel: " Mua ngay ",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(requireAdmin).mockResolvedValue({ id: "admin-1", email: null, name: null, role: USER_ROLE.ADMIN, notificationsReadAt: null });
  // Every asked-for media exists
  vi.mocked(getMediaByIds).mockImplementation(async (ids) => ids.map((id) => ({ id }) as Media));
});

describe("saveHomeBannerAction", () => {
  it("saves trimmed slides in order and expires the banner cache", async () => {
    const empty = { mediaId: MEDIA_B, title: "", description: "", linkUrl: "", linkLabel: "Bỏ" };
    await expect(saveHomeBannerAction({ enabled: true, slides: [SLIDE, empty] })).resolves.toEqual({ ok: true });

    expect(saveHomeBanner).toHaveBeenCalledWith({
      enabled: true,
      slides: [
        { mediaId: MEDIA_A, title: "Sale cuối năm", description: "Giảm đến 50%", linkUrl: "/khuyen-mai", linkLabel: "Mua ngay" },
        // Empty text is stored as null, and a label without a link is dropped
        { mediaId: MEDIA_B, title: null, description: null, linkUrl: null, linkLabel: null },
      ],
    });
    expect(getMediaByIds).toHaveBeenCalledWith([MEDIA_A, MEDIA_B]);
    expect(updateTag).toHaveBeenCalledWith("homeBanner");
    expect(refresh).toHaveBeenCalled();
  });

  it("saves an empty banner", async () => {
    await expect(saveHomeBannerAction({ enabled: true, slides: [] })).resolves.toEqual({ ok: true });
    expect(saveHomeBanner).toHaveBeenCalledWith({ enabled: true, slides: [] });
    expect(getMediaByIds).not.toHaveBeenCalled();
  });

  it("saves a banner switched off, still checking its images", async () => {
    await expect(saveHomeBannerAction({ enabled: false, slides: [SLIDE] })).resolves.toEqual({ ok: true });
    expect(saveHomeBanner).toHaveBeenCalledWith({ enabled: false, slides: [expect.objectContaining({ mediaId: MEDIA_A })] });
    expect(getMediaByIds).toHaveBeenCalledWith([MEDIA_A]);
    expect(updateTag).toHaveBeenCalledWith("homeBanner");
  });

  it("checks access first", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(new Error("forbidden"));
    await expect(saveHomeBannerAction({ enabled: true, slides: [SLIDE] })).rejects.toThrow("forbidden");
    expect(saveHomeBanner).not.toHaveBeenCalled();
  });

  it.each([
    ["no image", { mediaId: "" }, "Slide 2: Chọn ảnh cho slide."],
    ["a long title", { title: "a".repeat(81) }, "Slide 2: Tiêu đề tối đa 80 ký tự."],
    ["a long description", { description: "a".repeat(201) }, "Slide 2: Mô tả tối đa 200 ký tự."],
    ["mailto:", { linkUrl: "mailto:a@example.com" }, "Slide 2: Link phải bắt đầu bằng http://, https:// hoặc /."],
    ["a protocol-relative link", { linkUrl: "//evil.com" }, "Slide 2: Link phải bắt đầu bằng http://, https:// hoặc /."],
    ["a long button label", { linkLabel: "a".repeat(31) }, "Slide 2: Chữ trên nút tối đa 30 ký tự."],
  ])("rejects %s and names the slide", async (_name, patch, message) => {
    await expect(saveHomeBannerAction({ enabled: true, slides: [SLIDE, { ...SLIDE, ...patch }] })).resolves.toEqual({ ok: false, message });
    expect(saveHomeBanner).not.toHaveBeenCalled();
  });

  it("rejects too many slides and malformed input", async () => {
    await expect(saveHomeBannerAction({ enabled: true, slides: Array(MAX_BANNER_SLIDES + 1).fill(SLIDE) })).resolves.toEqual({
      ok: false,
      message: `Banner tối đa ${MAX_BANNER_SLIDES} slide.`,
    });
    await expect(saveHomeBannerAction(null)).resolves.toMatchObject({ ok: false });
    await expect(saveHomeBannerAction([SLIDE])).resolves.toMatchObject({ ok: false });
    await expect(saveHomeBannerAction({ slides: [] })).resolves.toEqual({ ok: false, message: "Dữ liệu banner không hợp lệ." });
    expect(saveHomeBanner).not.toHaveBeenCalled();
  });

  it("rejects an image deleted from the library", async () => {
    vi.mocked(getMediaByIds).mockResolvedValue([]);
    await expect(saveHomeBannerAction({ enabled: false, slides: [SLIDE] })).resolves.toEqual({
      ok: false,
      message: "Có ảnh đã bị xoá khỏi thư viện. Hãy đổi ảnh cho slide đó rồi lưu lại.",
    });
    expect(saveHomeBanner).not.toHaveBeenCalled();
  });

  it("reports a failed save without expiring the cache", async () => {
    vi.mocked(saveHomeBanner).mockRejectedValue(new Error("down"));
    await expect(saveHomeBannerAction({ enabled: true, slides: [SLIDE] })).resolves.toEqual({ ok: false, message: "Không lưu được banner. Vui lòng thử lại." });
    expect(updateTag).not.toHaveBeenCalled();
  });
});
