"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { NotificationBell } from "./NotificationBell";
import { SignOutButton } from "./SignOutButton";

const NAV_ITEMS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/orders", label: "Đơn hàng" },
  { href: "/admin/products", label: "Gói" },
  { href: "/admin/media", label: "Ảnh" },
  { href: "/admin/promo-codes", label: "Mã KM" },
  { href: "/admin/content", label: "Nội dung" },
  { href: "/admin/transactions", label: "Giao dịch" },
  { href: "/admin/users", label: "Người dùng" },
  { href: "/admin/settings", label: "Cài đặt" },
] as const;

export function AdminNav({ notificationsReadAt }: { notificationsReadAt: number | null }) {
  const pathname = usePathname();

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-foreground/10 px-6">
      <nav className="flex gap-1" aria-label="Quản trị">
        {NAV_ITEMS.map(({ href, label }) => {
          // Dashboard matches only itself; other sections also match their sub-pages
          const isActive = href === "/admin" ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-3 text-sm ${
                isActive ? "border-foreground font-medium" : "border-transparent text-foreground/70 hover:text-foreground"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-3 py-2">
        {/* New tab, so the admin page stays open */}
        <Link
          href="/"
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1 text-sm text-foreground/70 hover:text-foreground"
        >
          Xem trang web
          <ExternalLink className="size-3.5" aria-hidden />
        </Link>
        <SignOutButton />
        <NotificationBell initialReadAt={notificationsReadAt} />
      </div>
    </div>
  );
}
