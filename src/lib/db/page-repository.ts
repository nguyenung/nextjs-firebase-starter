import "server-only";

import { FieldValue, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { isAlreadyExistsError, isNotFoundError } from "@/lib/db/firestore-errors";
import { PAGE_SLUG_MAX_LENGTH, PAGE_SLUG_PATTERN, type PageDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const PAGES_COLLECTION = "pages";

export type Page = PageDocument & { slug: string };

/** Fields an admin edits; timestamps are set here and the slug never changes. */
export type PageFields = Pick<PageDocument, "title" | "description" | "content" | "published"> & { mediaIds: string[] };

function pagesCollection() {
  return getAdminDb().collection(PAGES_COLLECTION);
}

/** Format only; reserved slugs (existing routes) are the admin form's concern. */
export function isValidPageSlug(slug: string): boolean {
  return slug.length <= PAGE_SLUG_MAX_LENGTH && PAGE_SLUG_PATTERN.test(slug);
}

/** The page, published or not, or null when missing or not a valid slug (raw input is safe to pass). */
export async function getPage(slug: string): Promise<Page | null> {
  if (!isValidPageSlug(slug)) return null;
  const snapshot = await pagesCollection().doc(slug).get();
  // Only the server writes `pages`, so the stored shape is trusted
  return snapshot.exists ? { slug, ...(snapshot.data() as PageDocument) } : null;
}

/** The pages with these slugs that exist, in one batched read; invalid slugs are skipped. */
export async function getPagesBySlugs(slugs: readonly string[]): Promise<Page[]> {
  const unique = [...new Set(slugs)].filter(isValidPageSlug);
  if (unique.length === 0) return [];
  const collection = pagesCollection();
  const snapshots = await getAdminDb().getAll(...unique.map((slug) => collection.doc(slug)));
  // Only the server writes `pages`, so the stored shape is trusted
  return snapshots.filter((doc) => doc.exists).map((doc) => ({ slug: doc.id, ...(doc.data() as PageDocument) }));
}

/** Every page, drafts included, most recently edited first: the admin list. */
export async function listPages(): Promise<Page[]> {
  const snapshot = await pagesCollection().orderBy("updatedAt", "desc").get();
  // Only the server writes `pages`, so the stored shape is trusted
  return snapshot.docs.map((doc) => ({ slug: doc.id, ...(doc.data() as PageDocument) }));
}

/** Creates `pages/{slug}`; never overwrites, so a taken slug returns "already_exists". */
export async function createPage(slug: string, fields: PageFields): Promise<"created" | "already_exists"> {
  const data: WithFieldValue<PageDocument> = {
    ...fields,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  try {
    await pagesCollection().doc(slug).create(data);
    return "created";
  } catch (error) {
    if (isAlreadyExistsError(error)) return "already_exists";
    throw error;
  }
}

/** Merges the given fields into an existing page; never creates one. */
export async function updatePage(slug: string, patch: Partial<PageFields>): Promise<"updated" | "not_found"> {
  if (!isValidPageSlug(slug)) return "not_found";
  try {
    await pagesCollection().doc(slug).update({ ...patch, updatedAt: FieldValue.serverTimestamp() });
    return "updated";
  } catch (error) {
    if (isNotFoundError(error)) return "not_found";
    throw error;
  }
}

export async function deletePage(slug: string): Promise<"deleted" | "not_found"> {
  if (!isValidPageSlug(slug)) return "not_found";
  try {
    // The precondition turns a missing page into NOT_FOUND instead of a silent no-op
    await pagesCollection().doc(slug).delete({ exists: true });
    return "deleted";
  } catch (error) {
    if (isNotFoundError(error)) return "not_found";
    throw error;
  }
}

/**
 * Pages, drafts included, whose content shows this media, read inside `tx` so a delete can refuse
 * while the media is in use. Uses the automatic single-field index on `mediaIds`.
 */
export async function listPagesUsingMediaInTransaction(tx: Transaction, mediaId: string): Promise<Page[]> {
  const snapshot = await tx.get(pagesCollection().where("mediaIds", "array-contains", mediaId));
  // Only the server writes `pages`, so the stored shape is trusted
  return snapshot.docs.map((doc) => ({ slug: doc.id, ...(doc.data() as PageDocument) }));
}
