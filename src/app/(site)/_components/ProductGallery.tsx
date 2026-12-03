"use client";

import Image from "next/image";
import { useState } from "react";

type Props = {
  images: { id: string; url: string; alt: string }[];
  /** `sizes` of the large image, for the width it takes in the layout. */
  sizes: string;
};

/** The product's images: a large one and, with several, thumbnails to switch it. */
export function ProductGallery({ images, sizes }: Props) {
  const [index, setIndex] = useState(0);
  const current = images[index] ?? images[0];
  if (!current) return null;

  return (
    <div className="-mx-6 -mt-6 mb-6">
      <div className="relative aspect-[4/3] bg-foreground/5">
        <Image src={current.url} alt={current.alt} fill sizes={sizes} className="object-cover" />
      </div>
      {images.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto px-6 pt-3">
          {images.map((image, i) => (
            <li key={image.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Xem ảnh ${i + 1}`}
                aria-current={i === index}
                className={`relative block size-14 overflow-hidden rounded-md border-2 bg-foreground/5 ${
                  i === index ? "border-foreground" : "border-transparent hover:border-foreground/30"
                }`}
              >
                <Image src={image.url} alt="" fill sizes="56px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
