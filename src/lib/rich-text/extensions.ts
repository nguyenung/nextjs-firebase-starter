import type { Extensions } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import StarterKit from "@tiptap/starter-kit";

/**
 * An image from the media library. Stored content keeps only `mediaId` (the database stores ids,
 * never URLs); `src` and `alt` are filled in for the editor and the renderer from the library.
 */
export const MediaImage = Image.extend({
  addAttributes() {
    return { ...this.parent?.(), mediaId: { default: null } };
  },
}).configure({ inline: false, allowBase64: false });

/**
 * The formatting allowed in rich text, shared by the editor, the server-side check and the
 * renderer, so content can only use what all three know. Headings start at h2: the page title is
 * the h1. No code: marketing pages do not need it. Images come from the media library only.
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
  MediaImage,
];

/** Images per document: each is a lookup when the page renders. */
export const MAX_RICH_TEXT_IMAGES = 50;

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

/** What the editor and the renderer need of a library image a document shows. */
export type RichTextImage = { url: string; alt: string; width: number | null; height: number | null };

/**
 * The document with each image's `src` and `alt` filled in from the library, for the editor
 * (stored content has only `mediaId`). Images no longer in the library are dropped.
 */
export function withImageSources(doc: RichTextDocument, images: Readonly<Record<string, RichTextImage>>): RichTextDocument {
  const visit = (value: unknown): unknown[] => {
    if (!value || typeof value !== "object") return [value];
    const node = value as { type?: unknown; attrs?: { mediaId?: unknown }; content?: unknown[] };
    if (node.type === "image") {
      const image = typeof node.attrs?.mediaId === "string" ? images[node.attrs.mediaId] : undefined;
      return image ? [{ ...node, attrs: { ...node.attrs, src: image.url, alt: image.alt } }] : [];
    }
    return [Array.isArray(node.content) ? { ...node, content: node.content.flatMap(visit) } : node];
  };
  return visit(doc)[0] as RichTextDocument;
}
