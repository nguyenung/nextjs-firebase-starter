/**
 * Converts between moments and `<input type="datetime-local">` values ("2026-12-01T09:30") read as
 * Vietnam time. Vietnam is UTC+7 all year (no daylight saving), so a fixed offset is exact and the
 * result does not depend on the server's or the browser's time zone.
 */
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Default time of a start bound: admins usually mean "from the start of that day". */
export const START_OF_DAY = "00:00";
/** Default time of an end bound: "through the end of that day" (see vietnamDateTimeField). */
export const END_OF_DAY = "23:59";
const DATETIME_LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** The moment an admin meant by a datetime-local value, or null when it is not a real date and time. */
export function parseVietnamDateTime(value: string): Date | null {
  const match = DATETIME_LOCAL_PATTERN.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const utc = Date.UTC(year, month - 1, day, hour, minute) - VIETNAM_OFFSET_MS;
  const date = new Date(utc);
  // Date.UTC rolls over impossible values (Feb 30 → Mar 2); reject them instead
  const back = new Date(utc + VIETNAM_OFFSET_MS);
  const isSame =
    back.getUTCFullYear() === year &&
    back.getUTCMonth() === month - 1 &&
    back.getUTCDate() === day &&
    back.getUTCHours() === hour &&
    back.getUTCMinutes() === minute;
  return isSame ? date : null;
}

/** A datetime-local value showing this moment in Vietnam time. */
export function toVietnamDateTimeInput(date: Date): string {
  return new Date(date.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 16);
}
