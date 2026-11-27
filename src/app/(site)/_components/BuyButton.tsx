"use client";

import { ArrowRight, LogIn } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";

import { useAuth } from "@/components/AuthProvider";
import { Button, buttonClasses } from "@/components/Button";

/**
 * Link to checkout. Signed-out visitors would be bounced back here by the checkout guard without
 * explanation, so for them it explains that sign-in is needed and continues to checkout after it.
 */
export function BuyButton({ productCode }: { productCode: string }) {
  const { user, isLoading, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const href = `/checkout?product=${productCode}`;

  // `user` is published only once the session cookie exists, so checkout will accept the request
  useEffect(() => {
    if (needsSignIn && user) router.push(href);
  }, [needsSignIn, user, href, router]);

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    // While the auth state is still loading, let the link through: the guard handles a missing session
    if (isLoading || user) return;
    event.preventDefault();
    setNeedsSignIn(true);
  }

  return (
    <div className="mt-6">
      <Link href={href} onClick={handleClick} className={buttonClasses()}>
        Mua gói này
        <ArrowRight className="size-4" aria-hidden />
      </Link>

      {needsSignIn && !user && (
        <div role="status" className="mt-4 rounded-md bg-foreground/5 p-3 text-sm">
          <p>Bạn cần đăng nhập để mua gói này.</p>
          <Button variant="secondary" size="sm" onClick={signInWithGoogle} className="mt-3">
            <LogIn className="size-4" aria-hidden />
            Đăng nhập với Google
          </Button>
        </div>
      )}
    </div>
  );
}
