"use client";

import { LogIn, LogOut } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/Button";

export function AuthButton() {
  const { user, isLoading, error, signInWithGoogle, signOut } = useAuth();

  return (
    <div className="flex items-center gap-3">
      {error && (
        <p role="alert" className="max-w-xs text-right text-sm text-red-600">
          {error}
        </p>
      )}
      {user ? (
        <>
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
