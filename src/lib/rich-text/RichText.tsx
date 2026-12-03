import { renderToReactElement } from "@tiptap/static-renderer/pm/react";

import { RICH_TEXT_EXTENSIONS, type RichTextDocument } from "@/lib/rich-text/extensions";

/**
 * Stored rich text as React elements, rendered on the server without an editor. The document was
 * checked when it was saved (validateRichText), so only allowed nodes and safe links reach here;
 * no raw HTML is ever inserted.
 */
export function RichText({ doc, className = "" }: { doc: RichTextDocument; className?: string }) {
  return (
    <div className={`rich-text ${className}`}>
      {renderToReactElement({ content: doc as never, extensions: RICH_TEXT_EXTENSIONS })}
    </div>
  );
}
