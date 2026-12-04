import { requireAdmin } from "@/lib/auth/guards";
import { getHomeBanner } from "@/lib/db/home-banner-repository";
import { listMedia } from "@/lib/db/media-repository";
import { listPages } from "@/lib/db/page-repository";
import { listProducts } from "@/lib/db/product-repository";
import { formatBytes, formatDateTime } from "@/lib/format";
import { IMAGE_TYPES, isImageType } from "@/lib/media/image-types";
import { getStorageProvider } from "@/lib/storage";

import { Pagination } from "../_components/Pagination";
import { pagePosition, parseCursor } from "../_lib/pagination";
import { MediaCard, type MediaCardItem } from "./_components/MediaCard";
import { UploadPanel } from "./_components/UploadPanel";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const PAGE_SIZE = 24;

export default async function AdminMediaPage({ searchParams }: PageProps<"/admin/media">) {
  await requireAdmin();
  const storage = getStorageProvider();

  if (!storage) {
    return (
      <section className="w-full px-6 py-8">
        <h1 className="text-2xl font-semibold">Ảnh</h1>
        <p className="mt-4 max-w-xl rounded-md bg-foreground/5 p-4 text-sm text-foreground/70">
          Chưa cấu hình kho lưu trữ ảnh: đặt các biến <code>STORAGE_*</code> trong env (xem <code>.env.example</code>) rồi
          khởi động lại server.
        </p>
      </section>
    );
  }

  const params = await searchParams;
  const after = parseCursor(params.after);
  const [{ items, offset, total, nextCursor }, products, pages, banner] = await Promise.all([
    listMedia({ limit: PAGE_SIZE, after }),
    listProducts(),
    listPages(),
    getHomeBanner(),
  ]);
  const { page, pageCount } = pagePosition(offset, total, PAGE_SIZE);

  // Few products and pages, so the usage of every image on the page comes from one read of each
  const usedBy = new Map<string, string[]>();
  const addUse = (id: string, label: string) => usedBy.set(id, [...(usedBy.get(id) ?? []), label]);
  for (const product of products) for (const id of product.imageIds ?? []) addUse(id, `Gói ${product.name}`);
  for (const page of pages) for (const id of page.mediaIds ?? []) addUse(id, `Trang ${page.title}`);
  for (const id of new Set(banner.slides.map((slide) => slide.mediaId))) addUse(id, "Banner trang chủ");

  const cards: MediaCardItem[] = items.map((media) => ({
    id: media.id,
    url: storage.publicUrl(media.key),
    alt: media.alt,
    details: [
      media.width && media.height ? `${media.width} × ${media.height}` : null,
      formatBytes(media.size),
      isImageType(media.contentType) ? IMAGE_TYPES[media.contentType].toUpperCase() : media.contentType,
    ]
      .filter(Boolean)
      .join(" · "),
    createdAt: formatDateTime(media.createdAt.toDate()),
    usedBy: usedBy.get(media.id) ?? [],
  }));

  return (
    <section className="w-full px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Ảnh</h1>
          <p className="mt-1 text-sm text-foreground/60">
            Thư viện ảnh dùng cho gói và trang. Ảnh đang được dùng thì không xoá được.
          </p>
        </div>
        <UploadPanel />
      </div>

      {cards.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">Chưa có ảnh nào.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {cards.map((card) => (
            <MediaCard key={card.id} item={card} />
          ))}
        </ul>
      )}

      <Pagination
        page={page}
        pageCount={pageCount}
        firstHref="/admin/media"
        nextHref={nextCursor ? `/admin/media?after=${nextCursor}` : null}
      />
    </section>
  );
}
