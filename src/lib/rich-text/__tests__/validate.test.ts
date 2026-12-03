import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  EMPTY_RICH_TEXT,
  isAllowedLinkHref,
  MAX_RICH_TEXT_BYTES,
  MAX_RICH_TEXT_IMAGES,
  withImageSources,
} from "@/lib/rich-text/extensions";
import { RichText } from "@/lib/rich-text/RichText";
import { RICH_TEXT_ERROR, validateRichText } from "@/lib/rich-text/validate";

const text = (value: string, marks?: unknown[]) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const doc = (...content: unknown[]) => ({ type: "doc", content });
const ID_A = "AAAAAAAAAAAAAAAAAAAA";
const ID_B = "BBBBBBBBBBBBBBBBBBBB";
const image = (attrs: Record<string, unknown>) => ({ type: "image", attrs });
const link = (href: string, extra: Record<string, unknown> = {}) => ({ type: "link", attrs: { href, ...extra } });

describe("isAllowedLinkHref", () => {
  it.each(["https://example.com", "http://example.com/a?b=1", "mailto:a@example.com", "tel:+84901234567", "/gioi-thieu", "/"])(
    "allows %s",
    (href) => expect(isAllowedLinkHref(href)).toBe(true),
  );

  it.each(["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,x", "//evil.example", "/\\evil.example", "ftp://x", "example.com", "https://a b"])(
    "refuses %s",
    (href) => expect(isAllowedLinkHref(href)).toBe(false),
  );
});

describe("validateRichText", () => {
  it("accepts every allowed format and returns the normalized JSON", () => {
    const input = doc(
      { type: "heading", attrs: { level: 2 }, content: [text("Tiêu đề")] },
      paragraph(text("Đậm", [{ type: "bold" }]), text(" và link", [link("/checkout")])),
      { type: "bulletList", content: [{ type: "listItem", content: [paragraph(text("Một"))] }] },
      { type: "orderedList", content: [{ type: "listItem", content: [paragraph(text("Hai"))] }] },
      { type: "blockquote", content: [paragraph(text("Trích"))] },
      { type: "horizontalRule" },
    );

    const result = validateRichText(JSON.stringify(input));

    expect(result.ok).toBe(true);
    if (result.ok) expect(JSON.parse(result.json)).toEqual(result.doc);
  });

  it("accepts the empty document", () => {
    expect(validateRichText(JSON.stringify(EMPTY_RICH_TEXT)).ok).toBe(true);
  });

  it("keeps only the href of a link", () => {
    const result = validateRichText(
      JSON.stringify(doc(paragraph(text("x", [link(" https://example.com ", { target: "_blank", rel: "opener", class: "x", onclick: "alert(1)" })])))),
    );

    expect(result.ok && JSON.stringify(result.doc)).toContain('"attrs":{"href":"https://example.com"');
    expect(result.ok && result.json).not.toMatch(/_blank|opener|onclick/);
  });

  it.each([
    ["not JSON", "{", RICH_TEXT_ERROR.INVALID],
    ["not a document", JSON.stringify(paragraph(text("x"))), RICH_TEXT_ERROR.INVALID],
    ["an unknown node", JSON.stringify(doc({ type: "iframe", attrs: { src: "https://x" } })), RICH_TEXT_ERROR.UNSUPPORTED],
    ["an unknown mark", JSON.stringify(doc(paragraph(text("x", [{ type: "highlight" }])))), RICH_TEXT_ERROR.UNSUPPORTED],
    ["a level 1 heading", JSON.stringify(doc({ type: "heading", attrs: { level: 1 }, content: [text("x")] })), RICH_TEXT_ERROR.UNSUPPORTED],
    ["a code block", JSON.stringify(doc({ type: "codeBlock", content: [text("x")] })), RICH_TEXT_ERROR.UNSUPPORTED],
    ["a list item outside a list", JSON.stringify(doc({ type: "listItem", content: [paragraph(text("x"))] })), RICH_TEXT_ERROR.UNSUPPORTED],
    ["a javascript link", JSON.stringify(doc(paragraph(text("x", [link("javascript:alert(1)")])))), RICH_TEXT_ERROR.LINK],
    ["a link without href", JSON.stringify(doc(paragraph(text("x", [{ type: "link", attrs: {} }])))), RICH_TEXT_ERROR.LINK],
    ["an image without a media id", JSON.stringify(doc(image({ src: "https://evil.example/x.png" }))), RICH_TEXT_ERROR.IMAGE],
    ["an image with a malformed media id", JSON.stringify(doc(image({ mediaId: "../x" }))), RICH_TEXT_ERROR.IMAGE],
    [
      "too many images",
      JSON.stringify(doc(...Array.from({ length: MAX_RICH_TEXT_IMAGES + 1 }, () => image({ mediaId: ID_A })))),
      RICH_TEXT_ERROR.TOO_MANY_IMAGES,
    ],
    ["too much content", JSON.stringify(doc(paragraph(text("x".repeat(MAX_RICH_TEXT_BYTES))))), RICH_TEXT_ERROR.TOO_LARGE],
  ])("refuses %s", (_, json, error) => {
    expect(validateRichText(json)).toEqual({ ok: false, error });
  });
});

describe("images in rich text", () => {
  it("stores library images by media id only, and lists each id once", () => {
    const result = validateRichText(
      JSON.stringify(
        doc(
          image({ mediaId: ID_B, src: "https://media.test/b.png", alt: "B", title: "t", onerror: "x" }),
          paragraph(text("giữa")),
          image({ mediaId: ID_A }),
          image({ mediaId: ID_B }),
        ),
      ),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.mediaIds).toEqual([ID_B, ID_A]);
    expect(result.json).not.toMatch(/media\.test|onerror|"alt":"B"/);
  });

  it("fills in sources for the editor and drops images no longer in the library", () => {
    const stored = doc(image({ mediaId: ID_A }), { type: "blockquote", content: [image({ mediaId: ID_B })] });

    expect(withImageSources(stored as never, { [ID_A]: { url: "https://media.test/a.png", alt: "A", width: 1, height: 1 } })).toEqual(
      doc(image({ mediaId: ID_A, src: "https://media.test/a.png", alt: "A" }), { type: "blockquote", content: [] }),
    );
  });
});

describe("RichText", () => {
  it("renders the stored document as plain elements, links in the same tab", () => {
    const result = validateRichText(
      JSON.stringify(
        doc(
          { type: "heading", attrs: { level: 3 }, content: [text("Mục")] },
          paragraph(text("Xem "), text("chính sách", [link("/chinh-sach")])),
          { type: "bulletList", content: [{ type: "listItem", content: [paragraph(text("<b>không phải HTML</b>"))] }] },
        ),
      ),
    );
    if (!result.ok) throw new Error("fixture should be valid");

    const html = renderToStaticMarkup(createElement(RichText, { doc: result.doc }));

    expect(html).toBe(
      '<div class="rich-text "><h3>Mục</h3><p>Xem <a href="/chinh-sach">chính sách</a></p>' +
        "<ul><li><p>&lt;b&gt;không phải HTML&lt;/b&gt;</p></li></ul></div>",
    );
  });

  it("draws library images from the given map and leaves out unknown ones", () => {
    const result = validateRichText(JSON.stringify(doc(image({ mediaId: ID_A }), image({ mediaId: ID_B }))));
    if (!result.ok) throw new Error("fixture should be valid");

    const html = renderToStaticMarkup(
      createElement(RichText, {
        doc: result.doc,
        images: { [ID_A]: { url: "https://media.test/a.png", alt: "Ảnh A", width: 800, height: 600 } },
      }),
    );

    expect(html).toContain('alt="Ảnh A"');
    expect(html).toContain('width="800"');
    expect(html).toContain("media.test%2Fa.png");
    expect(html.match(/<img/g)).toHaveLength(1);
  });
});
