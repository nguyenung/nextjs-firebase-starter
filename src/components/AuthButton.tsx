"use client";

import { ChevronDown, LayoutDashboard, LogIn, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/Button";

const itemClasses =
  "flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-foreground/5 focus-visible:bg-foreground/5 focus-visible:outline-none";

/** Header auth area: a greeting that opens the account menu when signed in, sign-in otherwise. */
export function AuthButton() {
  const { user, isAdmin, isLoading, error, signInWithGoogle, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // While open, a click outside or Esc closes the menu (Esc also returns focus to the button)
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

  const close = () => setOpen(false);

  return (
    <div className="flex items-center gap-3">
      {error && (
        <p role="alert" className="max-w-xs text-right text-sm text-red-600">
          {error}
        </p>
      )}
      {user ? (
        <div
          ref={containerRef}
          className="relative"
          // Tabbing out of the menu closes it
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) close();
          }}
        >
          <Button
            ref={buttonRef}
            variant="ghost"
            size="sm"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((value) => !value)}
          >
            <span className="max-w-48 truncate">Hi, {user.displayName ?? user.email}</span>
            <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </Button>
          {open && (
            <ul
              id={menuId}
              className="absolute right-0 z-20 mt-1 min-w-44 rounded-md border border-foreground/15 bg-background p-1 shadow-lg"
            >
              {isAdmin && (
                <li>
                  <Link href="/admin" className={itemClasses} onClick={close}>
                    <LayoutDashboard className="size-4" aria-hidden />
                    Quản trị
                  </Link>
                </li>
              )}
              <li>
                <Link href="/account" className={itemClasses} onClick={close}>
                  <UserRound className="size-4" aria-hidden />
                  Tài khoản
                </Link>
              </li>
              <li className="mt-1 border-t border-foreground/10 pt-1">
                <button
                  type="button"
                  className={itemClasses}
                  onClick={() => {
                    close();
                    void signOut();
                  }}
                >
                  <LogOut className="size-4" aria-hidden />
                  Đăng xuất
                </button>
              </li>
            </ul>
          )}
        </div>
      ) : (
        <Button variant="secondary" size="sm" onClick={signInWithGoogle} disabled={isLoading}>
          <LogIn className="size-4" aria-hidden />
          Đăng nhập
        </Button>
      )}
    </div>
  );
}
