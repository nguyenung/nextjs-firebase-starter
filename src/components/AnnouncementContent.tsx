import Link from "next/link";

import { DEFAULT_ANNOUNCEMENT_LINK_LABEL } from "@/lib/announcement-status";

type Props = { message: string; linkUrl: string | null; linkLabel: string | null };

/** The text of the announcement bar; used by the bar itself and by the admin preview. */
export function AnnouncementContent({ message, linkUrl, linkLabel }: Props) {
  return (
    <p className="min-w-0 flex-1 text-center">
      {message}
      {linkUrl && (
        <>
          {" "}
          <Link href={linkUrl} className="font-medium whitespace-nowrap underline underline-offset-2">
            {linkLabel || DEFAULT_ANNOUNCEMENT_LINK_LABEL} →
          </Link>
        </>
      )}
    </p>
  );
}
