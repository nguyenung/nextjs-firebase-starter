import { TriangleAlert } from "lucide-react";

type StatTileProps = {
  label: string;
  value: string;
  /** One line explaining what is counted. */
  hint?: string;
  /** Marks a count that needs an admin's action; shown with an icon, not color alone. */
  needsAttention?: boolean;
};

export function StatTile({ label, value, hint, needsAttention = false }: StatTileProps) {
  return (
    <div
      className={`rounded-lg border p-4 ${needsAttention ? "border-amber-500/60 bg-amber-500/5" : "border-foreground/15"}`}
    >
      <p className="flex items-center gap-1.5 text-sm text-foreground/70">
        {needsAttention && <TriangleAlert className="size-4 text-amber-600" aria-label="Cần chú ý" />}
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-foreground/60">{hint}</p>}
    </div>
  );
}
