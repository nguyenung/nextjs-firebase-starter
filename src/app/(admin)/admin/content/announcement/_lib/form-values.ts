import { ANNOUNCEMENT_COLOR, type AnnouncementDocument } from "@/lib/db/types";

import { toVietnamDateTimeInput } from "../../../_lib/vietnam-time";
import type { AnnouncementFormValues } from "./actions";

export const EMPTY_ANNOUNCEMENT_VALUES: AnnouncementFormValues = {
  message: "",
  linkUrl: "",
  linkLabel: "",
  enabled: true,
  color: ANNOUNCEMENT_COLOR.DARK,
  startsAt: "",
  endsAt: "",
};

/** The saved announcement as the form shows it: plain strings, dates in Vietnam time. */
export function toFormValues(announcement: AnnouncementDocument | null): AnnouncementFormValues {
  if (!announcement) return EMPTY_ANNOUNCEMENT_VALUES;
  return {
    message: announcement.message,
    linkUrl: announcement.linkUrl ?? "",
    linkLabel: announcement.linkLabel ?? "",
    enabled: announcement.enabled,
    color: announcement.color,
    startsAt: announcement.startsAt ? toVietnamDateTimeInput(announcement.startsAt.toDate()) : "",
    endsAt: announcement.endsAt ? toVietnamDateTimeInput(announcement.endsAt.toDate()) : "",
  };
}
