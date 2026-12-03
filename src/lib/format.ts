const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

/** Formats an integer amount in VND, e.g. 500000 → "500.000 ₫". */
export function formatVnd(amount: number): string {
  return vndFormatter.format(amount);
}

const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  // Customers and orders are in Vietnam; render the same on any server
  timeZone: "Asia/Ho_Chi_Minh",
});

/** Formats a moment in Vietnam time, e.g. "17:15 30/11/2026". */
export function formatDateTime(date: Date): string {
  return dateTimeFormatter.format(date);
}

/** Formats a byte count for people, e.g. 5242880 → "5 MB", 1536 → "1,5 KB". */
export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(value)} ${units[unit]}`;
}
