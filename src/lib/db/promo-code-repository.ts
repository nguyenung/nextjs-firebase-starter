import "server-only";

import { FieldValue, type Transaction, type WithFieldValue } from "firebase-admin/firestore";

import { PROMO_CODE_PATTERN, type PromoCodeDocument, type PromoRedemptionDocument } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const PROMO_CODES_COLLECTION = "promoCodes";
const REDEMPTIONS_COLLECTION = "redemptions";

export type PromoCode = PromoCodeDocument & { code: string };

function promoCodeRef(code: string) {
  return getAdminDb().collection(PROMO_CODES_COLLECTION).doc(code);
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
