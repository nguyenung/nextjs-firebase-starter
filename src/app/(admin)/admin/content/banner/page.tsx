import { requireAdmin } from "@/lib/auth/guards";
import { getHomeBanner } from "@/lib/db/home-banner-repository";
import { getMediaItems } from "@/lib/media/images";
import { getStorageProvider } from "@/lib/storage";

import { BannerEditor, type EditorSlide } from "./_components/BannerEditor";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function BannerPage() {
  await requireAdmin();
  const storageEnabled = getStorageProvider() !== null;

  let enabled = true;
  let slides: EditorSlide[] = [];
  if (storageEnabled) {
    const saved = await getHomeBanner();
    enabled = saved.enabled;
    const images = new Map(
      (await getMediaItems(saved.slides.map((slide) => slide.mediaId))).map((image) => [image.id, image]),
    );
    slides = saved.slides.map((slide) => ({
      mediaId: slide.mediaId,
      // Gone from the library: the editor asks for another image before saving
      image: images.get(slide.mediaId) ?? null,
      title: slide.title ?? "",
      description: slide.description ?? "",
      linkUrl: slide.linkUrl ?? "",
      linkLabel: slide.linkLabel ?? "",
    }));
  }

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Banner trang chủ</h1>
      <p className="mt-1 text-sm text-foreground/60">
        Ảnh lớn đầu trang chủ, tự chuyển slide. Không có slide nào thì banner không hiện. Ảnh rộng (khoảng 21:9) hiện đẹp
        nhất.
      </p>
      {storageEnabled ? (
        <BannerEditor initialEnabled={enabled} initialSlides={slides} />
      ) : (
        <p className="mt-6 text-sm text-foreground/70">
          Chưa cấu hình lưu trữ ảnh (biến môi trường <code>STORAGE_*</code>), nên chưa dùng được banner.
        </p>
      )}
    </section>
  );
}
