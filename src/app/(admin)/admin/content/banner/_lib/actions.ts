"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { saveHomeBanner } from "@/lib/db/home-banner-repository";
import { getMediaByIds } from "@/lib/db/media-repository";
import {
  BANNER_DESCRIPTION_MAX_LENGTH,
  BANNER_LINK_LABEL_MAX_LENGTH,
  BANNER_TITLE_MAX_LENGTH,
  MAX_BANNER_SLIDES,
  type BannerSlide,
  type HomeBanner,
} from "@/lib/db/types";
import { HOME_BANNER_CACHE_TAG } from "@/lib/home-banner";
import { isMediaIdFormat } from "@/lib/media/image-types";
import { isAllowedMenuUrl } from "@/lib/menu-links";

export type SaveBannerResult = { ok: true } | { ok: false; message: string };

/** Optional text: trimmed, "" becomes null. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === "" ? null : value));

const slideSchema = z
  .object({
    mediaId: z.string().refine(isMediaIdFormat, "Chọn ảnh cho slide."),
    title: optionalText(BANNER_TITLE_MAX_LENGTH, `Tiêu đề tối đa ${BANNER_TITLE_MAX_LENGTH} ký tự.`),
    description: optionalText(BANNER_DESCRIPTION_MAX_LENGTH, `Mô tả tối đa ${BANNER_DESCRIPTION_MAX_LENGTH} ký tự.`),
    linkUrl: z
      .string()
      .trim()
      .refine((url) => url === "" || isAllowedMenuUrl(url), "Link phải bắt đầu bằng http://, https:// hoặc /.")
      .transform((url) => (url === "" ? null : url)),
    linkLabel: optionalText(BANNER_LINK_LABEL_MAX_LENGTH, `Chữ trên nút tối đa ${BANNER_LINK_LABEL_MAX_LENGTH} ký tự.`),
  })
  // A button label without a link would show nothing
  .transform((slide): BannerSlide => ({ ...slide, linkLabel: slide.linkUrl ? slide.linkLabel : null }));

const bannerSchema = z.object({
  enabled: z.boolean(),
  slides: z.array(slideSchema).max(MAX_BANNER_SLIDES, `Banner tối đa ${MAX_BANNER_SLIDES} slide.`),
}) satisfies z.ZodType<HomeBanner, unknown>;

/** The first problem, saying which slide it is in, e.g. "Slide 2: Tiêu đề tối đa 80 ký tự." */
function describeIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Dữ liệu banner không hợp lệ.";
  const [field, index] = issue.path;
  if (field !== "slides") return "Dữ liệu banner không hợp lệ.";
  return typeof index === "number" ? `Slide ${index + 1}: ${issue.message}` : issue.message;
}

/**
 * Replaces the home banner: its switch and its slides. Admins only; every image must still be in
 * the library, even while the banner is off.
 */
export async function saveHomeBannerAction(input: unknown): Promise<SaveBannerResult> {
  await requireAdmin();

  const parsed = bannerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: describeIssue(parsed.error) };
  const banner = parsed.data;

  try {
    const ids = [...new Set(banner.slides.map((slide) => slide.mediaId))];
    // An image can be deleted while the editor is open
    if (ids.length > 0 && (await getMediaByIds(ids)).length !== ids.length) {
      return { ok: false, message: "Có ảnh đã bị xoá khỏi thư viện. Hãy đổi ảnh cho slide đó rồi lưu lại." };
    }
    await saveHomeBanner(banner);
  } catch (error) {
    console.error("[admin/banner] Save failed:", error);
    return { ok: false, message: "Không lưu được banner. Vui lòng thử lại." };
  }

  updateTag(HOME_BANNER_CACHE_TAG);
  // Re-render the page, so the editor starts from what was saved
  refresh();
  return { ok: true };
}
