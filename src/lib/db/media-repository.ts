import "server-only";

import { FieldValue, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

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

/**
 * The media with these ids, in the order given; missing media and invalid ids are left out, and
 * repeated ids are read once. One batched read.
 */
export async function getMediaByIds(ids: readonly string[]): Promise<Media[]> {
  const unique = [...new Set(ids)].filter(isValidMediaId);
  if (unique.length === 0) return [];
  const collection = mediaCollection();
  const snapshots = await getAdminDb().getAll(...unique.map((id) => collection.doc(id)));
  const found = new Map<string, Media>();
  for (const snapshot of snapshots) {
    // Only the server writes `media`, so the stored shape is trusted
    if (snapshot.exists) found.set(snapshot.id, { id: snapshot.id, ...(snapshot.data() as MediaDocument) });
  }
  return unique.flatMap((id) => found.get(id) ?? []);
}

export async function getMediaInTransaction(tx: Transaction, id: string): Promise<Media | null> {
  if (!isValidMediaId(id)) return null;
  const snapshot = await tx.get(mediaCollection().doc(id));
  return snapshot.exists ? { id, ...(snapshot.data() as MediaDocument) } : null;
}

export function deleteMediaInTransaction(tx: Transaction, id: string): void {
  tx.delete(mediaCollection().doc(id));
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
