import Link from "next/link";

type Tab = {
  label: string;
  href: string;
  active: boolean;
  /** Shown after the label when given. */
  count?: number;
};

/**
 * Quick filters above an admin list. Kept visually light (text with a soft highlight on the
 * current one), so they read as a view switch rather than buttons that do something.
 */
export function FilterTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  return (
    <nav className="mt-4 flex flex-wrap gap-1 text-sm" aria-label={label}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={`rounded-full px-3 py-1 transition-colors ${
            tab.active ? "bg-foreground/10 font-medium text-foreground" : "text-foreground/60 hover:text-foreground"
          }`}
        >
          {tab.label}
          {tab.count !== undefined && <span className="ml-1 tabular-nums text-foreground/50">{tab.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
