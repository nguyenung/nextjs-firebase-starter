import "server-only";

import { FieldValue, type WithFieldValue } from "firebase-admin/firestore";

import { isAlreadyExistsError, isNotFoundError } from "@/lib/db/firestore-errors";
import { fetchPageByCreatedAt, type Page } from "@/lib/db/pagination";
import type { MediaDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const MEDIA_COLLECTION = "media";
// Firestore auto ids: 20 letters and digits
const MEDIA_ID_PATTERN = /^[A-Za-z0-9]{20}$/;

export type Media = MediaDocument & { id: string };

export type NewMedia = Omit<MediaDocument, "createdAt" | "updatedAt">;

function mediaCollection() {
  return getAdminDb().collection(MEDIA_COLLECTION);
}

export function isValidMediaId(id: string): boolean {
  return MEDIA_ID_PATTERN.test(id);
}

/** A fresh id for an upload, reserved before the file exists (no document is written yet). */
export function newMediaId(): string {
  return mediaCollection().doc().id;
}

/** Creates `media/{id}`; never overwrites, so confirming the same upload twice is reported. */
export async function createMedia(id: string, media: NewMedia): Promise<"created" | "already_exists"> {
  const data: WithFieldValue<MediaDocument> = {
    ...media,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  try {
    await mediaCollection().doc(id).create(data);
    return "created";
  } catch (error) {
    if (isAlreadyExistsError(error)) return "already_exists";
    throw error;
  }
}

/** The media, or null when missing or not a valid id (raw input is safe to pass). */
export async function getMedia(id: string): Promise<Media | null> {
  if (!isValidMediaId(id)) return null;
  const snapshot = await mediaCollection().doc(id).get();
  // Only the server writes `media`, so the stored shape is trusted
  return snapshot.exists ? { id, ...(snapshot.data() as MediaDocument) } : null;
}

/** One page of media, newest first. See fetchPageByCreatedAt; the cursor is a media id. */
export async function listMedia({ limit, after }: { limit: number; after: string | null }): Promise<Page<MediaDocument>> {
  const collection = mediaCollection();
  return fetchPageByCreatedAt<MediaDocument>(collection, collection, { limit, after });
}

export async function updateMediaAlt(id: string, alt: string): Promise<"updated" | "not_found"> {
  if (!isValidMediaId(id)) return "not_found";
  try {
    await mediaCollection().doc(id).update({ alt, updatedAt: FieldValue.serverTimestamp() });
    return "updated";
  } catch (error) {
    if (isNotFoundError(error)) return "not_found";
    throw error;
  }
}
