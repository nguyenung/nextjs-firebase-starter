import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { requireAdmin } from "@/lib/auth/guards";
import { getPage } from "@/lib/db/page-repository";
import { getRichTextImages } from "@/lib/media/images";
import { withImageSources, type RichTextDocument } from "@/lib/rich-text/extensions";
import { getStorageProvider } from "@/lib/storage";

import { PageForm } from "../_components/PageForm";
import { toFormValues } from "../_lib/form-values";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function EditContentPage({ params }: PageProps<"/admin/content/pages/[slug]">) {
  await requireAdmin();
  const { slug } = await params;
  const page = await getPage(slug);
  if (!page) notFound();
  // Stored content has only media ids; the editor needs each image's URL to show it. Without
  // storage there are no URLs, so the content is left as stored rather than losing its images.
  const storageEnabled = getStorageProvider() !== null;
  const content = storageEnabled
    ? JSON.stringify(
        withImageSources(JSON.parse(page.content) as RichTextDocument, await getRichTextImages(page.mediaIds ?? [])),
      )
    : page.content;

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">{page.title}</h1>
      <p className="mt-1 flex items-center gap-3 text-sm text-foreground/60">
        {page.published ? "Đã đăng" : "Nháp"}
        {page.published && (
          <Link href={`/${page.slug}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 hover:underline">
            Xem trang
            <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        )}
      </p>
      <PageForm mode="edit" initialValues={{ ...toFormValues(page), content }} imagesEnabled={storageEnabled} />
    </section>
  );
}
