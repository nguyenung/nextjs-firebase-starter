import { getSchema } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";

import {
  ALLOWED_HEADING_LEVELS,
  isAllowedLinkHref,
  MAX_RICH_TEXT_BYTES,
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
} as const;

export type RichTextError = (typeof RICH_TEXT_ERROR)[keyof typeof RICH_TEXT_ERROR];

export type RichTextResult = { ok: true; doc: RichTextDocument; json: string } | { ok: false; error: RichTextError };

class LinkError extends Error {}

/** Drops every link attribute but `href` and checks it; the editor may send target, rel or class. */
function normalizeLinks(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeLinks);
  if (!value || typeof value !== "object") return value;
  const node = { ...(value as Record<string, unknown>) };
  if (Array.isArray(node.marks)) {
    node.marks = node.marks.map((mark) => {
      if (!mark || typeof mark !== "object" || (mark as { type?: unknown }).type !== "link") return mark;
      const href = (mark as { attrs?: { href?: unknown } }).attrs?.href;
      if (typeof href !== "string" || !isAllowedLinkHref(href.trim())) throw new LinkError();
      return { type: "link", attrs: { href: href.trim() } };
    });
  }
  if (Array.isArray(node.content)) node.content = node.content.map(normalizeLinks);
  return node;
}

/**
 * Checks rich text sent by a client before it is stored: it must be a document the allowed
 * formatting can build, with safe links only. Returns the normalized document (attributes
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
    const node = Node.fromJSON(schema, normalizeLinks(parsed));
    // fromJSON accepts content the schema's rules forbid (e.g. a list item outside a list); check() does not
    node.check();
    // The schema does not validate attribute values; the renderer would show any level as h2
    let headingsOk = true;
    node.descendants((child) => {
      if (child.type.name === "heading" && !ALLOWED_HEADING_LEVELS.includes(child.attrs.level as number)) headingsOk = false;
    });
    if (!headingsOk) return { ok: false, error: RICH_TEXT_ERROR.UNSUPPORTED };
    const doc = node.toJSON() as RichTextDocument;
    return { ok: true, doc, json: JSON.stringify(doc) };
  } catch (error) {
    return { ok: false, error: error instanceof LinkError ? RICH_TEXT_ERROR.LINK : RICH_TEXT_ERROR.UNSUPPORTED };
  }
}

