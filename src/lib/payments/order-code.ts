import "server-only";

import { randomInt } from "node:crypto";

/**
 * Order codes are the prefix plus a fixed number of digits, e.g. `DH48213907`. Payers type the code
 * into the transfer memo, and banks may drop or alter punctuation, so codes use only uppercase
 * letters and digits. Set the same prefix as SePay's payment code prefix.
 */
export const ORDER_CODE_PREFIX = "DH";
export const ORDER_CODE_DIGITS = 8;

/** A random order code; callers must handle a collision with an existing order. */
export function generateOrderCode(): string {
  const digits = randomInt(0, 10 ** ORDER_CODE_DIGITS)
    .toString()
    .padStart(ORDER_CODE_DIGITS, "0");
  return `${ORDER_CODE_PREFIX}${digits}`;
}

// Not glued to other letters or digits, so `DH123456789` or `XDH12345678` do not match
const ORDER_CODE_IN_TEXT = new RegExp(`(?<![A-Z0-9])${ORDER_CODE_PREFIX}\\d{${ORDER_CODE_DIGITS}}(?![0-9])`, "i");

/** First order code in a transfer memo, uppercased; null when there is none. */
export function findOrderCode(text: string | null): string | null {
  return text?.match(ORDER_CODE_IN_TEXT)?.[0].toUpperCase() ?? null;
}
