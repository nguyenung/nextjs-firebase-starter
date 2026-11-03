import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { buttonClasses } from "@/components/Button";
import { Container } from "@/components/Container";

export default function HomePage() {
  return (
    <Container className="py-16">
      <h1 className="text-3xl font-semibold">Firebase Starter</h1>
      <p className="mt-4 text-foreground/70">Landing page.</p>
      <Link href="/account" className={`${buttonClasses()} mt-8`}>
        Bắt đầu
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </Container>
  );
}
