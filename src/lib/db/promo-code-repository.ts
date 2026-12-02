import "server-only";

import { FieldValue, Timestamp, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { isAlreadyExistsError, isNotFoundError } from "@/lib/db/firestore-errors";
import { fetchPageByCreatedAt, type Page } from "@/lib/db/pagination";
import { PROMO_CODE_PATTERN, type PromoCodeDocument, type PromoRedemptionDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const PROMO_CODES_COLLECTION = "promoCodes";
const REDEMPTIONS_COLLECTION = "redemptions";

export type PromoCode = PromoCodeDocument & { code: string };

/**
 * The terms an admin edits, with plain dates. `redemptionCount` is not here: only order creation
 * changes it, so an edit can never reset or forge the count.
 */
export type PromoCodeFields = Omit<
  PromoCodeDocument,
  "startsAt" | "endsAt" | "redemptionCount" | "createdAt" | "updatedAt"
> & {
  startsAt: Date | null;
  endsAt: Date | null;
};

function promoCodesCollection() {
  return getAdminDb().collection(PROMO_CODES_COLLECTION);
}

function promoCodeRef(code: string) {
  return promoCodesCollection().doc(code);
}

function toStoredTerms(fields: PromoCodeFields) {
  return {
    ...fields,
    startsAt: fields.startsAt ? Timestamp.fromDate(fields.startsAt) : null,
    endsAt: fields.endsAt ? Timestamp.fromDate(fields.endsAt) : null,
  };
}

function userRedemptionsQuery(code: string, userId: string, limit: number) {
  return promoCodeRef(code).collection(REDEMPTIONS_COLLECTION).where("userId", "==", userId).limit(limit);
}

/** Whether `code` can be a promo code id; callers normalize it (uppercase) first. */
export function isValidPromoCode(code: string): boolean {
  return PROMO_CODE_PATTERN.test(code);
}

function toPromoCode(code: string, data: unknown): PromoCode {
  // Only the server writes `promoCodes`, so the stored shape is trusted
  return { code, ...(data as PromoCodeDocument) };
}

/** The promo code, or null when missing or not a valid id (raw input is safe to pass). */
export async function getPromoCode(code: string): Promise<PromoCode | null> {
  if (!isValidPromoCode(code)) return null;
  const snapshot = await promoCodeRef(code).get();
  return snapshot.exists ? toPromoCode(code, snapshot.data()) : null;
}

export async function getPromoCodeInTransaction(tx: Transaction, code: string): Promise<PromoCode | null> {
  if (!isValidPromoCode(code)) return null;
  const snapshot = await tx.get(promoCodeRef(code));
  return snapshot.exists ? toPromoCode(code, snapshot.data()) : null;
}

/**
 * How many times the user has redeemed the code, counting at most `limit` (all a per-user limit
 * check needs). Inside a transaction the query is locked with the transaction, so two orders by
 * the same user cannot both see one redemption left.
 */
export async function countUserRedemptionsInTransaction(
  tx: Transaction,
  code: string,
  userId: string,
  limit: number,
): Promise<number> {
  return (await tx.get(userRedemptionsQuery(code, userId, limit))).size;
}

export async function countUserRedemptions(code: string, userId: string, limit: number): Promise<number> {
  return (await userRedemptionsQuery(code, userId, limit).get()).size;
}

/**
 * Records one use of the code by an order, in the transaction that creates the order: bumps
 * `redemptionCount` and writes `redemptions/{orderCode}`. The order code is unique, so a retried
 * transaction cannot count the same order twice.
 */
export function recordRedemptionInTransaction(
  tx: Transaction,
  code: string,
  redemption: { orderCode: string; userId: string; discount: number },
): void {
  const ref = promoCodeRef(code);
  tx.update(ref, { redemptionCount: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() });
  const data: WithFieldValue<PromoRedemptionDocument> = {
    userId: redemption.userId,
    discount: redemption.discount,
    createdAt: FieldValue.serverTimestamp(),
  };
  tx.create(ref.collection(REDEMPTIONS_COLLECTION).doc(redemption.orderCode), data);
}

/**
 * Every code, newest first, up to `max`. The admin list filters by status, which depends on the
 * current time and on redemption counts (not queryable in Firestore), so it reads the codes and
 * filters them in memory; a site has few enough codes for that.
 */
export async function listAllPromoCodes(max: number): Promise<PromoCode[]> {
  const snapshot = await promoCodesCollection().orderBy("createdAt", "desc").limit(max).get();
  return snapshot.docs.map((doc) => toPromoCode(doc.id, doc.data()));
}

/**
 * Creates `promoCodes/{code}` with no redemptions. Never overwrites: orders and redemptions refer
 * to the code, so a taken code returns "already_exists". The caller validates and normalizes it.
 */
export async function createPromoCode(code: string, fields: PromoCodeFields): Promise<"created" | "already_exists"> {
  const data: WithFieldValue<PromoCodeDocument> = {
    ...toStoredTerms(fields),
    redemptionCount: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  try {
    await promoCodeRef(code).create(data);
    return "created";
  } catch (error) {
    if (isAlreadyExistsError(error)) return "already_exists";
    throw error;
  }
}

/**
 * Replaces the terms of an existing code (or, with only `active`, turns it on or off). Never
 * touches `redemptionCount`. Returns "not_found" instead of creating, also for an invalid code.
 */
export async function updatePromoCode(
  code: string,
  patch: PromoCodeFields | Pick<PromoCodeFields, "active">,
): Promise<"updated" | "not_found"> {
  if (!isValidPromoCode(code)) return "not_found";
  const terms = "type" in patch ? toStoredTerms(patch) : patch;
  try {
    await promoCodeRef(code).update({ ...terms, updatedAt: FieldValue.serverTimestamp() });
    return "updated";
  } catch (error) {
    if (isNotFoundError(error)) return "not_found";
    throw error;
  }
}

/** One page of a code's redemptions, newest first; the item id is the order code. */
export async function listRedemptions(
  code: string,
  { limit, after }: { limit: number; after: string | null },
): Promise<Page<PromoRedemptionDocument>> {
  const redemptions = promoCodeRef(code).collection(REDEMPTIONS_COLLECTION);
  return fetchPageByCreatedAt<PromoRedemptionDocument>(redemptions, redemptions, { limit, after });
}
