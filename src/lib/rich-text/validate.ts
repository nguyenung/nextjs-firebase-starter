import { getSchema } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";

import { isMediaIdFormat } from "@/lib/media/image-types";
import {
  ALLOWED_HEADING_LEVELS,
  isAllowedLinkHref,
  MAX_RICH_TEXT_BYTES,
  MAX_RICH_TEXT_IMAGES,
  RICH_TEXT_EXTENSIONS,
  type RichTextDocument,
} from "@/lib/rich-text/extensions";

const schema = getSchema(RICH_TEXT_EXTENSIONS);

export const RICH_TEXT_ERROR = {
  /** Not JSON, or over MAX_RICH_TEXT_BYTES. */
  INVALID: "invalid",
  TOO_LARGE: "too_large",
  /** A node, mark or structure the allowed formatting does not have. */
  UNSUPPORTED: "unsupported",
  /** A link to something other than isAllowedLinkHref accepts. */
  LINK: "link",
  /** An image that is not from the media library (no valid `mediaId`). */
  IMAGE: "image",
  /** More than MAX_RICH_TEXT_IMAGES images. */
  TOO_MANY_IMAGES: "too_many_images",
} as const;

export type RichTextError = (typeof RICH_TEXT_ERROR)[keyof typeof RICH_TEXT_ERROR];

export type RichTextResult =
  | {
      ok: true;
      doc: RichTextDocument;
      json: string;
      /** Library images the document shows, each once, in order of appearance. */
      mediaIds: string[];
    }
  | { ok: false; error: RichTextError };

class ContentError extends Error {
  constructor(readonly error: RichTextError) {
    super(error);
  }
}

/**
 * Keeps only what is stored of links and images: a link's `href` (the editor may send target,
 * rel or class) and an image's `mediaId` (never its URL: that is built from the library when the
 * page renders). Checks both and collects the image ids.
 */
function normalize(value: unknown, mediaIds: string[]): unknown {
  if (Array.isArray(value)) return value.map((item) => normalize(item, mediaIds));
  if (!value || typeof value !== "object") return value;
  const node = { ...(value as Record<string, unknown>) };
  if (node.type === "image") {
    const mediaId = (node.attrs as { mediaId?: unknown } | undefined)?.mediaId;
    if (typeof mediaId !== "string" || !isMediaIdFormat(mediaId)) throw new ContentError(RICH_TEXT_ERROR.IMAGE);
    mediaIds.push(mediaId);
    node.attrs = { mediaId };
  }
  if (Array.isArray(node.marks)) {
    node.marks = node.marks.map((mark) => {
      if (!mark || typeof mark !== "object" || (mark as { type?: unknown }).type !== "link") return mark;
      const href = (mark as { attrs?: { href?: unknown } }).attrs?.href;
      if (typeof href !== "string" || !isAllowedLinkHref(href.trim())) throw new ContentError(RICH_TEXT_ERROR.LINK);
      return { type: "link", attrs: { href: href.trim() } };
    });
  }
  if (Array.isArray(node.content)) node.content = node.content.map((child) => normalize(child, mediaIds));
  return node;
}

/**
 * Checks rich text sent by a client before it is stored: it must be a document the allowed
 * formatting can build, with safe links and library images only. Returns the normalized document (attributes
 * outside the schema dropped) and its JSON, which is what gets stored.
 */
export function validateRichText(json: string): RichTextResult {
  if (new TextEncoder().encode(json).length > MAX_RICH_TEXT_BYTES) return { ok: false, error: RICH_TEXT_ERROR.TOO_LARGE };

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: RICH_TEXT_ERROR.INVALID };
  }
  if (!parsed || typeof parsed !== "object" || (parsed as { type?: unknown }).type !== "doc") {
    return { ok: false, error: RICH_TEXT_ERROR.INVALID };
  }

  try {
    const mediaIds: string[] = [];
    const node = Node.fromJSON(schema, normalize(parsed, mediaIds));
    if (mediaIds.length > MAX_RICH_TEXT_IMAGES) return { ok: false, error: RICH_TEXT_ERROR.TOO_MANY_IMAGES };
    // fromJSON accepts content the schema's rules forbid (e.g. a list item outside a list); check() does not
    node.check();
    // The schema does not validate attribute values; the renderer would show any level as h2
    let headingsOk = true;
    node.descendants((child) => {
      if (child.type.name === "heading" && !ALLOWED_HEADING_LEVELS.includes(child.attrs.level as number)) headingsOk = false;
    });
    if (!headingsOk) return { ok: false, error: RICH_TEXT_ERROR.UNSUPPORTED };
    const doc = node.toJSON() as RichTextDocument;
    return { ok: true, doc, json: JSON.stringify(doc), mediaIds: [...new Set(mediaIds)] };
  } catch (error) {
    return { ok: false, error: error instanceof ContentError ? error.error : RICH_TEXT_ERROR.UNSUPPORTED };
  }
}

