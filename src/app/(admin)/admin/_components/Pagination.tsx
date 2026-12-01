import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { buttonClasses } from "@/components/Button";

type Props = {
  page: number;
  pageCount: number;
  /** Link to page 1; shown from page 2 on. */
  firstHref: string;
  /** Link to the next page; null on the last page. */
  nextHref: string | null;
};

/** Cursor pagination goes forward only, so "first page" stands in for "previous". */
export function Pagination({ page, pageCount, firstHref, nextHref }: Props) {
  const linkClass = buttonClasses({ variant: "secondary", size: "sm" });

  return (
    <nav className="mt-4 flex flex-wrap items-center justify-end gap-3" aria-label="Phân trang">
      <span className="text-sm text-foreground/70">
        Trang {page} / {pageCount}
      </span>
      {page > 1 && (
        <Link href={firstHref} className={linkClass}>
          Về trang đầu
        </Link>
      )}
      {nextHref && (
        <Link href={nextHref} className={linkClass}>
          Trang sau
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </nav>
  );
}
