"use client";

import { LogIn } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/Button";
import { SIGN_IN_PARAM, SIGN_IN_REQUIRED } from "@/lib/auth/sign-in-redirect";

/** Explains why the visitor landed here when a guard sent them home to sign in. */
export function SignInNotice() {
  const { user, isLoading, signInWithGoogle } = useAuth();
  const router = useRouter();
  const signInRequired = useSearchParams().get(SIGN_IN_PARAM) === SIGN_IN_REQUIRED;

  // Drop the param once signed in, so a reload or shared link does not show a stale prompt
  useEffect(() => {
    if (signInRequired && user) router.replace("/");
  }, [signInRequired, user, router]);

  if (!signInRequired || isLoading || user) return null;

  return (
    <div role="status" className="mb-8 flex flex-wrap items-center gap-3 rounded-md bg-foreground/5 p-4 text-sm">
      <p className="flex-1">Vui lòng đăng nhập để tiếp tục.</p>
      <Button variant="secondary" size="sm" onClick={signInWithGoogle}>
        <LogIn className="size-4" aria-hidden />
        Đăng nhập với Google
      </Button>
    </div>
  );
}
