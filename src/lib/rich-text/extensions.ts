import type { Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

/**
 * The formatting allowed in rich text, shared by the editor, the server-side check and the
 * renderer, so content can only use what all three know. Headings start at h2: the page title is
 * the h1. No code: marketing pages do not need it.
 */
export const ALLOWED_HEADING_LEVELS: readonly number[] = [2, 3];

export const RICH_TEXT_EXTENSIONS: Extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    code: false,
    codeBlock: false,
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      // Links open in the same tab; the stored mark keeps only its href (see validateRichText)
      HTMLAttributes: { target: null, rel: null },
    },
  }),
];

/** Tiptap's JSON for a document. */
export type RichTextDocument = { type: "doc"; content?: unknown[] };

export const EMPTY_RICH_TEXT: RichTextDocument = { type: "doc", content: [{ type: "paragraph" }] };

/** Largest stored document, as JSON text (a Firestore document holds at most 1 MiB). */
export const MAX_RICH_TEXT_BYTES = 200_000;

/**
 * Link targets allowed in content: web, mail and phone links, and paths on this site. Anything
 * else (`javascript:`, `data:`, protocol-relative `//host`) could run script or leave the site
 * unexpectedly.
 */
export function isAllowedLinkHref(href: string): boolean {
  if (href.startsWith("/")) return !href.startsWith("//") && !href.startsWith("/\\");
  return /^(https?:\/\/|mailto:|tel:)/i.test(href) && !/\s/.test(href);
}
