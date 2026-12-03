import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Container } from "@/components/Container";
import { getPublishedPage } from "@/lib/pages";
import { RichText } from "@/lib/rich-text/RichText";

// Pages are created at any time, so there is no list of params at build time (with Cache
// Components, generateStaticParams would have to return at least one page). The params are read
// inside Suspense instead: Next.js serves the static shell, renders the page, and with Partial
// Prefetching keeps the result for the next visit. The data itself is cached per slug.

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublishedPage(slug);
  if (!page) return {};
  return { title: page.title, description: page.description || undefined };
}

async function StaticPage({ params }: Pick<PageProps<"/[slug]">, "params">) {
  const { slug } = await params;
  const page = await getPublishedPage(slug);
  if (!page) notFound();

  return (
    <article>
      <h1 className="text-3xl font-semibold">{page.title}</h1>
      <RichText doc={page.content} images={page.images} className="mt-8" />
    </article>
  );
}

export default function Page({ params }: PageProps<"/[slug]">) {
  return (
    <Container className="max-w-3xl py-16">
      <Suspense fallback={<div className="h-64" aria-busy="true" />}>
        <StaticPage params={params} />
      </Suspense>
    </Container>
  );
}
