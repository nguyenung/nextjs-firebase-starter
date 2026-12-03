import type { Node } from "@tiptap/pm/model";
import { renderToReactElement } from "@tiptap/static-renderer/pm/react";
import Image from "next/image";

import { RICH_TEXT_EXTENSIONS, type RichTextDocument, type RichTextImage } from "@/lib/rich-text/extensions";

/** Used when the library does not know an image's size: next/image needs one, CSS keeps the real ratio. */
const FALLBACK_SIZE = { width: 1200, height: 800 };

type Props = {
  doc: RichTextDocument;
  /** Library images by media id; an image missing here (deleted, or no storage) is left out. */
  images?: Readonly<Record<string, RichTextImage>>;
  className?: string;
};

/**
 * Stored rich text as React elements, rendered on the server without an editor. The document was
 * checked when it was saved (validateRichText), so only allowed nodes and safe links reach here;
 * no raw HTML is ever inserted. Images carry only a media id and are drawn from the library.
 */
export function RichText({ doc, images = {}, className = "" }: Props) {
  return (
    <div className={`rich-text ${className}`}>
      {renderToReactElement({
        content: doc as never,
        extensions: RICH_TEXT_EXTENSIONS,
        options: {
          nodeMapping: {
            image: ({ node }: { node: Node }) => {
              const mediaId = node.attrs.mediaId as string | null;
              const image = mediaId ? images[mediaId] : undefined;
              if (!image) return null;
              const size = image.width && image.height ? { width: image.width, height: image.height } : FALLBACK_SIZE;
              return (
                <Image
                  src={image.url}
                  alt={image.alt}
                  {...size}
                  // Never wider than the image itself, nor than the screen
                  sizes={`min(${size.width}px, 100vw)`}
                  className="h-auto max-w-full rounded-md"
                />
              );
            },
          },
        },
      })}
    </div>
  );
}
