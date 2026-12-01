/**
 * Reads the `after` cursor param: a document id (order code or uid). Anything else is ignored,
 * e.g. a `/`, which would break the document path.
 */
export function parseCursor(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : null;
}

/** 1-based page number and page count for a page that starts after `offset` items. */
export function pagePosition(offset: number, total: number, pageSize: number) {
  return {
    page: Math.floor(offset / pageSize) + 1,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}
