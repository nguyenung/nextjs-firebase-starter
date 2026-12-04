import { ANNOUNCEMENT_STATUS, getAnnouncementStatus, type AnnouncementStatus } from "@/lib/announcement-status";
import { requireAdmin } from "@/lib/auth/guards";
import { getAnnouncement } from "@/lib/db/announcement-repository";

import { AnnouncementForm } from "./_components/AnnouncementForm";
import { toFormValues } from "./_lib/form-values";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const STATUS: Record<AnnouncementStatus, { label: string; className: string }> = {
  [ANNOUNCEMENT_STATUS.LIVE]: { label: "Đang hiện", className: "bg-green-600/15 text-green-700 dark:text-green-400" },
  [ANNOUNCEMENT_STATUS.SCHEDULED]: { label: "Chưa tới giờ", className: "bg-blue-600/15 text-blue-700 dark:text-blue-400" },
  [ANNOUNCEMENT_STATUS.EXPIRED]: { label: "Đã hết hạn", className: "bg-foreground/10 text-foreground/70" },
  [ANNOUNCEMENT_STATUS.OFF]: { label: "Đang tắt", className: "bg-foreground/10 text-foreground/70" },
};

export default async function AnnouncementPage() {
  await requireAdmin();
  const announcement = await getAnnouncement();
  const status = announcement
    ? STATUS[
        getAnnouncementStatus(
          {
            enabled: announcement.enabled,
            startsAt: announcement.startsAt?.toMillis() ?? null,
            endsAt: announcement.endsAt?.toMillis() ?? null,
          },
          new Date().getTime(),
        )
      ]
    : null;

  return (
    <section className="w-full px-6 py-8">
      <h1 className="flex items-center gap-3 text-2xl font-semibold">
        Thanh thông báo
        {status && (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`}>{status.label}</span>
        )}
      </h1>
      <p className="mt-1 text-sm text-foreground/60">Hiện trên đầu mọi trang công khai, khách đóng được.</p>
      <AnnouncementForm initialValues={toFormValues(announcement)} />
    </section>
  );
}
