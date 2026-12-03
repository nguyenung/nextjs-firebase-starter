"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { menuLinkProps, type MenuLink } from "@/lib/menu-links";

function isActive(pathname: string | null, href: string): boolean {
  return pathname !== null && href.startsWith("/") && (pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)));
}

/** The header menu with the current page's link highlighted. */
export function SiteNav({ links }: { links: MenuLink[] }) {
  return <SiteNavView links={links} pathname={usePathname()} />;
}

/**
 * The header menu: links next to the logo on wide screens, a ☰ button with a panel on small ones.
 * Without a pathname (the prerendered shell of a dynamic route) nothing is highlighted yet.
 */
export function SiteNavView({ links, pathname }: { links: MenuLink[]; pathname: string | null }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  // While open, a click outside or Esc closes the panel (Esc also returns focus to the button)
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (links.length === 0) return null;

  const linkClasses = (active: boolean) =>
    `rounded-md px-3 py-2 text-sm ${active ? "font-medium text-foreground" : "text-foreground/70 hover:text-foreground"}`;

  return (
    <div ref={containerRef} className="flex items-center">
      <nav aria-label="Menu chính" className="hidden items-center gap-1 md:flex">
        {links.map((link) => {
          const active = isActive(pathname, link.href);
          return (
            <Link
              key={`${link.href}-${link.label}`}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={linkClasses(active)}
              {...menuLinkProps(link)}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <button
        ref={buttonRef}
        type="button"
        aria-label={open ? "Đóng menu" : "Mở menu"}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="rounded-md p-2 hover:bg-foreground/5 md:hidden"
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>
      {open && (
        <nav
          id={panelId}
          aria-label="Menu chính"
          className="absolute inset-x-0 top-14 z-20 border-b border-foreground/10 bg-background px-4 py-2 shadow-sm md:hidden"
        >
          <ul>
            {links.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <li key={`${link.href}-${link.label}`}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={`block ${linkClasses(active)}`}
                    {...menuLinkProps(link)}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
