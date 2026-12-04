import { ANNOUNCEMENT_COLOR, type AnnouncementColor } from "@/lib/db/types";

/**
 * How each bar color looks, and its name in the admin form. Full class names, so Tailwind finds
 * them; each pairs a background with a text color that stays readable on it.
 */
export const ANNOUNCEMENT_COLORS: Record<AnnouncementColor, { label: string; className: string }> = {
  [ANNOUNCEMENT_COLOR.DARK]: { label: "Tối", className: "bg-foreground text-background" },
  [ANNOUNCEMENT_COLOR.BLUE]: { label: "Xanh dương", className: "bg-blue-600 text-white" },
  [ANNOUNCEMENT_COLOR.GREEN]: { label: "Xanh lá", className: "bg-green-700 text-white" },
  [ANNOUNCEMENT_COLOR.AMBER]: { label: "Vàng", className: "bg-amber-400 text-neutral-950" },
  [ANNOUNCEMENT_COLOR.RED]: { label: "Đỏ", className: "bg-red-600 text-white" },
  [ANNOUNCEMENT_COLOR.VIOLET]: { label: "Tím", className: "bg-violet-600 text-white" },
};

/** Classes of a color, falling back to the default bar for a value the palette does not have. */
export function announcementColorClasses(color: string): string {
  return (ANNOUNCEMENT_COLORS[color as AnnouncementColor] ?? ANNOUNCEMENT_COLORS[ANNOUNCEMENT_COLOR.DARK]).className;
}
