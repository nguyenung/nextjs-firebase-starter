import { Flame, UserRound } from "lucide-react";
import Link from "next/link";

import { buttonClasses } from "@/components/Button";
import { Container } from "@/components/Container";

export function Header() {
  return (
    <header className="border-b border-foreground/10">
      <Container className="flex h-14 items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Flame className="size-5" aria-hidden />
          Firebase Starter
        </Link>
        {/* TODO(task 4.1): show sign-in / sign-out based on the auth state */}
        <nav>
          <Link href="/account" className={buttonClasses({ variant: "ghost", size: "sm" })}>
            <UserRound className="size-4" aria-hidden />
            Tài khoản
          </Link>
        </nav>
      </Container>
    </header>
  );
}
