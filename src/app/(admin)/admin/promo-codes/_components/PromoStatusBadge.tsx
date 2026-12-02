import { PROMO_STATUS, PROMO_STATUS_LABELS, type PromoStatus } from "../_lib/describe";

const STATUS_CLASSES: Record<PromoStatus, string> = {
  [PROMO_STATUS.ACTIVE]: "bg-green-600/15 text-green-700 dark:text-green-400",
  [PROMO_STATUS.NOT_STARTED]: "bg-blue-600/15 text-blue-700 dark:text-blue-400",
  [PROMO_STATUS.EXHAUSTED]: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  [PROMO_STATUS.EXPIRED]: "bg-foreground/10 text-foreground/70",
  [PROMO_STATUS.OFF]: "bg-foreground/10 text-foreground/70",
};

export function PromoStatusBadge({ status }: { status: PromoStatus }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_CLASSES[status]}`}>
      {PROMO_STATUS_LABELS[status]}
    </span>
  );
}
