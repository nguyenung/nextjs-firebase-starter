"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin/content/pages", label: "Trang" },
  { href: "/admin/content/menus", label: "Menu" },
  { href: "/admin/content/announcement", label: "Thông báo" },
  { href: "/admin/content/banner", label: "Banner" },
] as const;

/** Sections of the content area, under one "Nội dung" entry in the admin nav. */
export function ContentTabs() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 border-b border-foreground/10 px-6" aria-label="Nội dung">
      {TABS.map(({ href, label }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              active ? "border-foreground font-medium" : "border-transparent text-foreground/70 hover:text-foreground"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
