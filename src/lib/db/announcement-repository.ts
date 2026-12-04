import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { ANNOUNCEMENT_COLOR, type AnnouncementColor, type AnnouncementDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const SETTINGS_COLLECTION = "settings";
const ANNOUNCEMENT_ID = "announcement";

export type AnnouncementFields = Omit<AnnouncementDocument, "startsAt" | "endsAt" | "updatedAt"> & {
  startsAt: Date | null;
  endsAt: Date | null;
};

function announcementRef() {
  return getAdminDb().collection(SETTINGS_COLLECTION).doc(ANNOUNCEMENT_ID);
}

const optionalString = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
const COLORS: readonly string[] = Object.values(ANNOUNCEMENT_COLOR);
const readColor = (value: unknown) =>
  typeof value === "string" && COLORS.includes(value) ? (value as AnnouncementColor) : ANNOUNCEMENT_COLOR.DARK;
const optionalTimestamp = (value: unknown) => (value instanceof Timestamp ? value : null);

/** The saved announcement, or null before the first save (or without a message). */
export async function getAnnouncement(): Promise<AnnouncementDocument | null> {
  const data = (await announcementRef().get()).data();
  if (!data || typeof data.message !== "string" || data.message === "" || !(data.updatedAt instanceof Timestamp)) {
    return null;
  }
  return {
    message: data.message,
    linkUrl: optionalString(data.linkUrl),
    linkLabel: optionalString(data.linkLabel),
    enabled: data.enabled === true,
    // Saved before colors existed, or an unknown value: the default dark bar
    color: readColor(data.color),
    startsAt: optionalTimestamp(data.startsAt),
    endsAt: optionalTimestamp(data.endsAt),
    updatedAt: data.updatedAt,
  };
}

/** Replaces the announcement, creating the document on first save. */
export async function saveAnnouncement(fields: AnnouncementFields): Promise<void> {
  await announcementRef().set({
    ...fields,
    startsAt: fields.startsAt ? Timestamp.fromDate(fields.startsAt) : null,
    endsAt: fields.endsAt ? Timestamp.fromDate(fields.endsAt) : null,
    updatedAt: FieldValue.serverTimestamp(),
  });
}
