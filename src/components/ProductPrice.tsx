import { formatVnd } from "@/lib/format";

type Props = {
  listPrice: number;
  price: number;
  /** Whole percentage off, shown as a badge; null for a fixed discount or none. */
  percentOff: number | null;
};

/** A product's selling price, with the list price struck through while a discount applies. */
export function ProductPrice({ listPrice, price, percentOff }: Props) {
  if (price >= listPrice) return <p className="mt-4 text-2xl font-semibold">{formatVnd(price)}</p>;

  return (
    <div className="mt-4 flex flex-wrap items-baseline gap-x-2">
      <p className="text-2xl font-semibold">{formatVnd(price)}</p>
      <p className="text-sm text-foreground/60">
        <s>{formatVnd(listPrice)}</s>
        <span className="sr-only"> (giá gốc)</span>
      </p>
      <span className="rounded-full bg-red-600/10 px-2 py-0.5 text-xs font-medium text-red-700 dark:text-red-400">
        {percentOff ? `−${percentOff}%` : `−${formatVnd(listPrice - price)}`}
      </span>
    </div>
  );
}
