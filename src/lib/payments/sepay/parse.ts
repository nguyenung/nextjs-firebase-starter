import "server-only";

import { z } from "zod";

export const SEPAY_TRANSFER_TYPE = {
  IN: "in",
  OUT: "out",
} as const;

export type SepayTransferType = (typeof SEPAY_TRANSFER_TYPE)[keyof typeof SEPAY_TRANSFER_TYPE];

/** A bank transaction reported by SePay, normalized for payment processing. */
export type SepayTransaction = {
  /** SePay transaction id; stays the same across retries, so it is the dedup key. */
  id: string;
  transferType: SepayTransferType;
  /** VND, always positive. */
  amount: number;
  /** Transfer memo written by the payer; holds the order code. */
  content: string;
  /** Payment code SePay extracted from the memo with the configured prefix; null when none matched. */
  code: string | null;
  /** When the bank recorded it; null when SePay sent no parsable date. */
  transactionDate: Date | null;
  gateway: string | null;
  accountNumber: string | null;
  referenceCode: string | null;
};

const optionalText = z
  .string()
  .nullish()
  .transform((value) => value || null);

// Strict on the fields payment processing relies on, lenient on the rest: rejecting a real payment
// because of a cosmetic field would lose it. Field list: https://developer.sepay.vn/en/sepay-webhooks
const payloadSchema = z.object({
  // Documented as an integer; also accept a numeric string in case it is ever sent quoted
  id: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).transform(String),
  transferType: z.enum([SEPAY_TRANSFER_TYPE.IN, SEPAY_TRANSFER_TYPE.OUT]),
  transferAmount: z.number().int().positive(),
  content: z
    .string()
    .nullish()
    .transform((value) => value ?? ""),
  code: optionalText,
  transactionDate: optionalText,
  gateway: optionalText,
  accountNumber: optionalText,
  referenceCode: optionalText,
});

export type ParseResult = { success: true; transaction: SepayTransaction } | { success: false; error: string };

/** Parses a SePay webhook body. The webhook must be configured to send JSON (the default). */
export function parseSepayWebhook(rawBody: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return { success: false, error: "Body is not valid JSON" };
  }

  const result = payloadSchema.safeParse(json);
  if (!result.success) {
    // Field names only: the payload holds bank details
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join(".") || "(root)"))];
    return { success: false, error: `Invalid fields: ${fields.join(", ")}` };
  }

  const { transferAmount, transactionDate, ...rest } = result.data;
  return {
    success: true,
    transaction: { ...rest, amount: transferAmount, transactionDate: parseVietnamDateTime(transactionDate) },
  };
}

/** SePay sends `YYYY-MM-DD HH:mm:ss` in Vietnam time (UTC+7, no daylight saving). */
function parseVietnamDateTime(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value.replace(" ", "T")}+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}
