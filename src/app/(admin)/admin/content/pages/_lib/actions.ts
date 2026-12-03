"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { getMediaByIds } from "@/lib/db/media-repository";
import { createPage, deletePage, isValidPageSlug, updatePage, type PageFields } from "@/lib/db/page-repository";
import { PAGE_SLUG_MAX_LENGTH } from "@/lib/db/types";
import { MENUS_CACHE_TAG } from "@/lib/menus";
import { pageCacheTag } from "@/lib/pages";
import { MAX_RICH_TEXT_IMAGES } from "@/lib/rich-text/extensions";
import { RICH_TEXT_ERROR, validateRichText, type RichTextError } from "@/lib/rich-text/validate";

import { RESERVED_PAGE_SLUGS } from "./slug";

/** What the admin typed, sent back with an error so the form keeps it. */
export type PageFormValues = {
  slug: string;
  title: string;
  description: string;
  /** Editor document as JSON. */
  content: string;
  published: boolean;
};

export type PageFormState =
  | { status: "idle" }
  | { status: "saved"; values: PageFormValues }
  | { status: "error"; message: string; values: PageFormValues };

const RICH_TEXT_MESSAGES: Record<RichTextError, string> = {
  [RICH_TEXT_ERROR.INVALID]: "Nội dung không hợp lệ. Vui lòng tải lại trang và thử lại.",
  [RICH_TEXT_ERROR.TOO_LARGE]: "Nội dung quá dài.",
  [RICH_TEXT_ERROR.UNSUPPORTED]: "Nội dung có định dạng không được hỗ trợ.",
  [RICH_TEXT_ERROR.LINK]: "Link chỉ được là http(s)://, mailto:, tel: hoặc đường dẫn bắt đầu bằng /.",
  [RICH_TEXT_ERROR.IMAGE]: "Ảnh trong nội dung phải được chọn từ thư viện ảnh (nút Ảnh trên thanh công cụ).",
  [RICH_TEXT_ERROR.TOO_MANY_IMAGES]: `Mỗi trang tối đa ${MAX_RICH_TEXT_IMAGES} ảnh.`,
};

const slugSchema = z
  .string()
  .trim()
  .refine(
    isValidPageSlug,
    `Slug chỉ gồm chữ thường, số và dấu -, tối đa ${PAGE_SLUG_MAX_LENGTH} ký tự (ví dụ: gioi-thieu).`,
  )
  .refine((slug) => !RESERVED_PAGE_SLUGS.has(slug), "Slug này trùng một đường dẫn có sẵn của site, hãy chọn slug khác.");

const fieldsSchema = z.object({
  title: z.string().trim().min(1, "Nhập tiêu đề.").max(150, "Tiêu đề tối đa 150 ký tự."),
  description: z.string().trim().max(300, "Mô tả tối đa 300 ký tự."),
  content: z.string().transform((json, ctx) => {
    const result = validateRichText(json);
    if (!result.ok) {
      ctx.addIssue({ code: "custom", message: RICH_TEXT_MESSAGES[result.error] });
      return z.NEVER;
    }
    // The normalized document is stored, never the client's JSON as sent
    return { json: result.json, mediaIds: result.mediaIds };
  }),
  published: z.boolean(),
});

const MISSING_IMAGES_MESSAGE = "Có ảnh đã bị xoá khỏi thư viện. Hãy bỏ ảnh đó khỏi nội dung rồi lưu lại.";

/**
 * The fields to store, or an error message: the content's images must still be in the library
 * (one could be deleted while the editor is open).
 */
async function toPageFields(data: z.output<typeof fieldsSchema>): Promise<PageFields | string> {
  const { content, ...rest } = data;
  if (content.mediaIds.length > 0 && (await getMediaByIds(content.mediaIds)).length !== content.mediaIds.length) {
    return MISSING_IMAGES_MESSAGE;
  }
  return { ...rest, content: content.json, mediaIds: content.mediaIds };
}

function readValues(formData: FormData): PageFormValues {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    slug: text("slug"),
    title: text("title"),
    description: text("description"),
    content: text("content"),
    // An unchecked checkbox is left out of the form data
    published: formData.get("published") === "on",
  };
}

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dữ liệu không hợp lệ.";
}

const FAILED_MESSAGE = "Không lưu được trang. Vui lòng thử lại.";

/** Creates a page and opens the list. Admins only; the slug is chosen here and never changes. */
export async function createPageAction(_previous: PageFormState, formData: FormData): Promise<PageFormState> {
  await requireAdmin();

  const values = readValues(formData);
  const slug = slugSchema.safeParse(values.slug);
  if (!slug.success) return { status: "error", message: firstIssue(slug.error), values };
  const fields = fieldsSchema.safeParse(values);
  if (!fields.success) return { status: "error", message: firstIssue(fields.error), values };

  try {
    const page = await toPageFields(fields.data);
    if (typeof page === "string") return { status: "error", message: page, values };
    if ((await createPage(slug.data, page)) === "already_exists") {
      return { status: "error", message: `Slug "${slug.data}" đã được dùng cho một trang khác.`, values };
    }
  } catch (error) {
    console.error("[admin/pages] Create failed:", error);
    return { status: "error", message: FAILED_MESSAGE, values };
  }

  // A visit while the slug was free cached "no page"; expire it
  updateTag(pageCacheTag(slug.data));
  // Menus hide items whose page is a draft or gone
  updateTag(MENUS_CACHE_TAG);
  redirect("/admin/content/pages");
}

/** Saves an existing page. Admins only; the slug only identifies the page. */
export async function updatePageAction(_previous: PageFormState, formData: FormData): Promise<PageFormState> {
  await requireAdmin();

  const values = readValues(formData);
  const fields = fieldsSchema.safeParse(values);
  if (!fields.success) return { status: "error", message: firstIssue(fields.error), values };

  try {
    const page = await toPageFields(fields.data);
    if (typeof page === "string") return { status: "error", message: page, values };
    if ((await updatePage(values.slug, page)) === "not_found") {
      return { status: "error", message: "Không tìm thấy trang.", values };
    }
  } catch (error) {
    console.error("[admin/pages] Update failed:", error);
    return { status: "error", message: FAILED_MESSAGE, values };
  }

  updateTag(pageCacheTag(values.slug));
  // Menus hide items whose page is a draft or gone
  updateTag(MENUS_CACHE_TAG);
  // Re-render the page, so the heading and status show what was saved
  refresh();
  return { status: "saved", values };
}

const publishedSchema = z.object({
  slug: z.string().refine(isValidPageSlug),
  published: z.enum(["true", "false"]).transform((value) => value === "true"),
});

/** Publishes a draft or takes a page back to draft (its URL then 404s). Admins only. */
export async function setPagePublishedAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const parsed = publishedSchema.safeParse({ slug: formData.get("slug"), published: formData.get("published") });
  if (!parsed.success) throw new Error("Invalid page publish form");

  if ((await updatePage(parsed.data.slug, { published: parsed.data.published })) === "not_found") {
    throw new Error(`Page ${parsed.data.slug} not found`);
  }

  updateTag(pageCacheTag(parsed.data.slug));
  // Menus hide items whose page is a draft or gone
  updateTag(MENUS_CACHE_TAG);
  refresh();
}

/** Deletes a page for good; its URL then 404s. Admins only. */
export async function deletePageAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const slug = formData.get("slug");
  if (typeof slug !== "string" || !isValidPageSlug(slug)) throw new Error("Invalid page delete form");

  if ((await deletePage(slug)) === "not_found") throw new Error(`Page ${slug} not found`);

  updateTag(pageCacheTag(slug));
  // Menus hide items whose page is a draft or gone
  updateTag(MENUS_CACHE_TAG);
  refresh();
}
