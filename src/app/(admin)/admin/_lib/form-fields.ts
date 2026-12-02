import { z } from "zod";

import { parseVietnamDateTime } from "./vietnam-time";

// Plain digits, or digits grouped by thousands as admins type them: "199.000", "199,000", "199 000".
// Separators must group exactly three digits, so a decimal such as "10000.5" is rejected, not read as 100005
const WHOLE_NUMBER_PATTERN = /^(\d+|\d{1,3}([.,\s]\d{3})+)$/;

/** A non-negative whole number typed in a form (thousands separators allowed), or null when it is not one. */
export function parseWholeNumber(input: string): number | null {
  const value = input.trim();
  return WHOLE_NUMBER_PATTERN.test(value) ? Number(value.replace(/[\s.,]/g, "")) : null;
}

const MINUTE_MS = 60 * 1000;

/**
 * An optional datetime-local value ("2026-12-31T23:59") read as Vietnam time: "" becomes null,
 * anything that is not a real date and time is an issue naming `label`.
 *
 * Inputs have minute precision. A start bound is the beginning of its minute. An end bound
 * (`{ end: true }`) covers its whole minute, so "23:59" means through the end of the day instead
 * of stopping 59 seconds early; it is stored as the last millisecond of that minute.
 */
export function vietnamDateTimeField(label: string, { end = false }: { end?: boolean } = {}) {
  return z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (value === "") return null;
      const date = parseVietnamDateTime(value);
      if (!date) {
        ctx.addIssue({ code: "custom", message: `${label} không hợp lệ.` });
        return z.NEVER;
      }
      return end ? new Date(date.getTime() + MINUTE_MS - 1) : date;
    });
}

/**
 * Whether an end bound (from vietnamDateTimeField with `end: true`) falls in a later minute than
 * the start bound. The same minute for both is treated as a mistake, not a one-minute window.
 */
export function endsAfterStart(start: Date, end: Date): boolean {
  return end.getTime() - (MINUTE_MS - 1) > start.getTime();
}
