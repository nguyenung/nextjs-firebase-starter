import "server-only";

import type { CollectionReference, Query, Timestamp } from "firebase-admin/firestore";

export type Page<T> = {
  items: (T & { id: string })[];
  /** Matching documents that come before this page; with the page size it gives the page number. */
  offset: number;
  /** Matching documents across all pages. */
  total: number;
  /** Pass as `after` to get the next page; null on the last page. */
  nextCursor: string | null;
};

/**
 * One page of `query`, newest first by `createdAt`. Cursor-based: `after` is the id of the last
 * document on the previous page, so each page reads only its own documents (an offset would bill
 * the skipped ones). The total and the page position come from count aggregations, billed as one
 * read per 1,000 documents. An unknown cursor starts from the first page.
 *
 * Every document must have a `createdAt` Timestamp. Documents created in the same millisecond
 * share a position, which can shift the page number by one.
 */
export async function fetchPageByCreatedAt<T>(
  collection: CollectionReference,
  query: Query,
  { limit, after }: { limit: number; after: string | null },
): Promise<Page<T>> {
  const cursor = after ? await collection.doc(after).get() : null;
  const cursorCreatedAt = cursor?.exists ? (cursor.get("createdAt") as Timestamp) : null;

  let pageQuery = query.orderBy("createdAt", "desc");
  if (cursor?.exists) pageQuery = pageQuery.startAfter(cursor);

  const [snapshot, total, offset] = await Promise.all([
    // One extra document tells whether a next page exists
    pageQuery.limit(limit + 1).get(),
    query.count().get(),
    // Documents up to and including the cursor, i.e. those on earlier pages
    cursorCreatedAt ? query.where("createdAt", ">=", cursorCreatedAt).count().get() : null,
  ]);

  const docs = snapshot.docs.slice(0, limit);
  return {
    // Callers pass collections only the server writes, so the stored shape is trusted
    items: docs.map((doc) => ({ ...(doc.data() as T), id: doc.id })),
    offset: offset?.data().count ?? 0,
    total: total.data().count,
    nextCursor: snapshot.size > limit ? docs[docs.length - 1].id : null,
  };
}
