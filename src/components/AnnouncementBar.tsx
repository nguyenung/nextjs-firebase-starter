import { AnnouncementBarClient } from "@/components/AnnouncementBarClient";
import { AnnouncementContent } from "@/components/AnnouncementContent";
import { getPublicAnnouncement } from "@/lib/announcement";
import { announcementScript } from "@/lib/announcement-script";

/** The announcement bar above the header of every public page, when one is enabled. */
export async function AnnouncementBar() {
  const announcement = await getPublicAnnouncement();
  if (!announcement) return null;
  return (
    <>
      <AnnouncementBarClient
        version={announcement.version}
        color={announcement.color}
        startsAt={announcement.startsAt}
        endsAt={announcement.endsAt}
      >
        <AnnouncementContent
          message={announcement.message}
          linkUrl={announcement.linkUrl}
          linkLabel={announcement.linkLabel}
        />
      </AnnouncementBarClient>
      <script dangerouslySetInnerHTML={{ __html: announcementScript(announcement) }} />
    </>
  );
}
