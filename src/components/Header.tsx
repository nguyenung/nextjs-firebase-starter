import { Flame } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { AuthButton } from "@/components/AuthButton";
import { Container } from "@/components/Container";
import { SiteNav, SiteNavView } from "@/components/SiteNav";
import { getPublicMenus } from "@/lib/menus";

export async function Header() {
  const { header } = await getPublicMenus();
  return (
    <header className="relative border-b border-foreground/10">
      <Container className="flex h-14 items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold">
            <Flame className="size-5" aria-hidden />
            Firebase Starter
          </Link>
          {/* The pathname is only known at request time on dynamic routes (/[slug]); the shell shows
              the links unhighlighted until it streams in */}
          <Suspense fallback={<SiteNavView links={header} pathname={null} />}>
            <SiteNav links={header} />
          </Suspense>
        </div>
        <div className="flex items-center gap-2">
          <AuthButton />
        </div>
      </Container>
    </header>
  );
}
