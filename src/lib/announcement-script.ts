import {
  ANNOUNCEMENT_BAR_ID,
  ANNOUNCEMENT_DISMISSED_KEY,
  type AnnouncementWindow,
} from "@/lib/announcement-status";

/**
 * Runs as soon as the bar is parsed, before the first paint: hides it outside its window or when
 * this browser closed this version, so it never flashes. Mirrors AnnouncementBarClient.
 */
export function announcementScript(announcement: AnnouncementWindow & { version: string }): string {
  const data = JSON.stringify({
    id: ANNOUNCEMENT_BAR_ID,
    key: ANNOUNCEMENT_DISMISSED_KEY,
    version: announcement.version,
    startsAt: announcement.startsAt,
    endsAt: announcement.endsAt,
  }).replace(/</g, "\\u003c");
  return `(function(d){var b=document.getElementById(d.id);if(!b)return;var n=Date.now(),h=(d.startsAt!==null&&n<d.startsAt)||(d.endsAt!==null&&n>=d.endsAt);if(!h){try{h=localStorage.getItem(d.key)===d.version}catch(e){}}if(h)b.hidden=true})(${data})`;
}
