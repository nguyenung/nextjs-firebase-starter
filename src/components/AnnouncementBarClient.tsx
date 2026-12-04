"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { announcementColorClasses } from "@/lib/announcement-colors";
import {
  ANNOUNCEMENT_BAR_ID,
  ANNOUNCEMENT_DISMISSED_KEY,
  isInAnnouncementWindow,
  nextAnnouncementChange,
  type AnnouncementWindow,
} from "@/lib/announcement-status";

/** setTimeout fires at once for longer delays; such a change is left to the next page load. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

function isDismissed(version: string): boolean {
  try {
    return localStorage.getItem(ANNOUNCEMENT_DISMISSED_KEY) === version;
  } catch {
    // Storage blocked (private mode, settings): the bar just shows
    return false;
  }
}

type Props = AnnouncementWindow & { version: string; color: string; children: ReactNode };

/**
 * The bar's shell. Whether it shows depends on the time and on this browser, so it is decided
 * here and in the inline script the server renders after it (before the first paint), never in
 * the cached HTML. Visibility is set on the DOM directly: the script may already have hidden the
 * bar before React hydrates.
 */
export function AnnouncementBarClient({ version, color, startsAt, endsAt, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  // Show or hide now, then again at the next start or end, for a tab left open
  useEffect(() => {
    const bounds = { startsAt, endsAt };
    let timer: ReturnType<typeof setTimeout> | undefined;
    function update() {
      const bar = ref.current;
      if (!bar) return;
      const now = Date.now();
      bar.hidden = isDismissed(version) || !isInAnnouncementWindow(bounds, now);
      const next = nextAnnouncementChange(bounds, now);
      if (next !== null && next - now < MAX_TIMEOUT_MS) timer = setTimeout(update, next - now + 1);
    }
    update();
    return () => clearTimeout(timer);
  }, [version, startsAt, endsAt]);

  function dismiss() {
    try {
      localStorage.setItem(ANNOUNCEMENT_DISMISSED_KEY, version);
    } catch {
      // Not remembered: the bar shows again on the next page
    }
    if (ref.current) ref.current.hidden = true;
  }

  return (
    <div
      ref={ref}
      id={ANNOUNCEMENT_BAR_ID}
      role="region"
      aria-label="Thông báo"
      className={`text-sm ${announcementColorClasses(color)}`}
      // The inline script may set `hidden` before hydration
      suppressHydrationWarning
    >
      <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-2">
        {/* Balances the close button, so the text stays centered */}
        <span className="size-7 shrink-0" aria-hidden />
        {children}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Đóng thông báo"
          className="shrink-0 rounded p-1.5 opacity-80 hover:opacity-100"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
