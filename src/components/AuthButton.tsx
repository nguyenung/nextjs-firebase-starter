"use client";

import { LayoutDashboard, LogIn, LogOut, UserRound } from "lucide-react";
import Link from "next/link";

import { useAuth } from "@/components/AuthProvider";
import { Button, buttonClasses } from "@/components/Button";

/** Header auth area: admin and account links and sign-out when signed in, sign-in otherwise. */
export function AuthButton() {
  const { user, isAdmin, isLoading, error, signInWithGoogle, signOut } = useAuth();

  return (
    <div className="flex items-center gap-3">
      {error && (
        <p role="alert" className="max-w-xs text-right text-sm text-red-600">
          {error}
        </p>
      )}
      {user ? (
        <>
          {isAdmin && (
            <Link href="/admin" className={buttonClasses({ variant: "ghost", size: "sm" })}>
              <LayoutDashboard className="size-4" aria-hidden />
              Quản trị
            </Link>
          )}
          <Link href="/account" className={buttonClasses({ variant: "ghost", size: "sm" })}>
            <UserRound className="size-4" aria-hidden />
            Tài khoản
          </Link>
          <span className="hidden max-w-40 truncate text-sm text-foreground/70 sm:inline">
            {user.displayName ?? user.email}
          </span>
          <Button variant="ghost" size="sm" onClick={signOut}>
            <LogOut className="size-4" aria-hidden />
            Đăng xuất
          </Button>
        </>
      ) : (
        <Button variant="secondary" size="sm" onClick={signInWithGoogle} disabled={isLoading}>
          <LogIn className="size-4" aria-hidden />
          Đăng nhập
        </Button>
      )}
    </div>
  );
}
