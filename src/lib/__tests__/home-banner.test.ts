import { beforeEach, describe, expect, it, vi } from "vitest";

import { getHomeBanner } from "@/lib/db/home-banner-repository";
import { getPublicHomeBanner } from "@/lib/home-banner";
import { getMediaItems } from "@/lib/media/images";

vi.mock("next/cache", () => ({ cacheTag: vi.fn() }));
vi.mock("@/lib/db/home-banner-repository", () => ({ getHomeBanner: vi.fn() }));
vi.mock("@/lib/media/images", () => ({ MEDIA_CACHE_TAG: "media", getMediaItems: vi.fn() }));

const slide = (mediaId: string, title: string | null) => ({
  mediaId,
  title,
  description: null,
  linkUrl: "/a",
  linkLabel: null,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getPublicHomeBanner", () => {
  it("joins slides with their images, skipping missing images and falling back to the title for alt", async () => {
    vi.mocked(getHomeBanner).mockResolvedValue({
      enabled: true,
      slides: [slide("a", "Sale"), slide("gone", "X"), slide("a", null)],
    });
    vi.mocked(getMediaItems).mockResolvedValue([{ id: "a", url: "https://media.test/a.webp", alt: "", width: 2100, height: 900 }]);

    await expect(getPublicHomeBanner()).resolves.toEqual([
      {
        id: "0-a",
        image: { url: "https://media.test/a.webp", alt: "Sale", width: 2100, height: 900 },
        title: "Sale",
        description: null,
        linkUrl: "/a",
        linkLabel: null,
      },
      {
        id: "2-a",
        image: { url: "https://media.test/a.webp", alt: "", width: 2100, height: 900 },
        title: null,
        description: null,
        linkUrl: "/a",
        linkLabel: null,
      },
    ]);
  });

  it("is empty without slides", async () => {
    vi.mocked(getHomeBanner).mockResolvedValue({ enabled: true, slides: [] });
    vi.mocked(getMediaItems).mockResolvedValue([]);
    await expect(getPublicHomeBanner()).resolves.toEqual([]);
  });

  it("is empty while the banner is switched off", async () => {
    vi.mocked(getHomeBanner).mockResolvedValue({ enabled: false, slides: [slide("a", "Sale")] });
    await expect(getPublicHomeBanner()).resolves.toEqual([]);
    expect(getMediaItems).not.toHaveBeenCalled();
  });
});
