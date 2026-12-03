"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/Button";
import {
  MAX_MENU_ITEMS,
  MENU_ITEM_TYPE,
  MENU_LABEL_MAX_LENGTH,
  type MenuItem,
  type MenuItemType,
  type SiteMenus,
} from "@/lib/db/types";

import { saveMenusAction } from "../_lib/actions";

export type PageOption = { slug: string; title: string; published: boolean };

/** An item being edited; `key` only keeps React rows stable while items move. */
type DraftItem = { key: number; label: string; type: MenuItemType; pageSlug: string; url: string; newTab: boolean };
type MenuName = keyof SiteMenus;

const MENUS: { name: MenuName; title: string }[] = [
  { name: "header", title: "Menu đầu trang" },
  { name: "footer", title: "Menu chân trang" },
];

const inputClasses = "w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm";

/** Keys come from positions, not a global counter, so server and client render the same ids. */
function toDraft(item: MenuItem, key: number): DraftItem {
  return {
    key,
    label: item.label,
    type: item.type,
    pageSlug: item.pageSlug ?? "",
    url: item.url ?? "",
    newTab: item.newTab,
  };
}

function toItem(draft: DraftItem): MenuItem {
  const page = draft.type === MENU_ITEM_TYPE.PAGE;
  return {
    label: draft.label,
    type: draft.type,
    pageSlug: page ? draft.pageSlug || null : null,
    url: page ? null : draft.url,
    newTab: draft.newTab,
  };
}

function MenuItemRow({
  menuName,
  item,
  index,
  count,
  pages,
  onChange,
  onMove,
  onRemove,
}: {
  menuName: MenuName;
  item: DraftItem;
  index: number;
  count: number;
  pages: PageOption[];
  onChange: (patch: Partial<DraftItem>) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
}) {
  const id = `${menuName}-item-${item.key}`;
  // A page item pointing at a page deleted since: shown so the admin sees why saving fails
  const missingPage = item.type === MENU_ITEM_TYPE.PAGE && item.pageSlug !== "" && !pages.some((p) => p.slug === item.pageSlug);

  return (
    <li className="grid gap-3 rounded-md border border-foreground/15 p-3 md:grid-cols-[1fr_8rem_1.5fr_auto] md:items-end">
      <div>
        <label htmlFor={`${id}-label`} className="block text-xs font-medium text-foreground/70">
          Tên mục
        </label>
        <input
          id={`${id}-label`}
          value={item.label}
          maxLength={MENU_LABEL_MAX_LENGTH}
          onChange={(event) => onChange({ label: event.target.value })}
          className={`mt-1 ${inputClasses}`}
        />
      </div>
      <div>
        <label htmlFor={`${id}-type`} className="block text-xs font-medium text-foreground/70">
          Loại
        </label>
        <select
          id={`${id}-type`}
          value={item.type}
          onChange={(event) => onChange({ type: event.target.value as MenuItemType })}
          className={`mt-1 ${inputClasses}`}
        >
          <option value={MENU_ITEM_TYPE.PAGE}>Trang</option>
          <option value={MENU_ITEM_TYPE.URL}>URL</option>
        </select>
      </div>
      <div>
        {item.type === MENU_ITEM_TYPE.PAGE ? (
          <>
            <label htmlFor={`${id}-page`} className="block text-xs font-medium text-foreground/70">
              Trang
            </label>
            <select
              id={`${id}-page`}
              value={item.pageSlug}
              onChange={(event) => onChange({ pageSlug: event.target.value })}
              className={`mt-1 ${inputClasses}`}
            >
              <option value="">Chọn trang...</option>
              {missingPage && <option value={item.pageSlug}>/{item.pageSlug} (đã xoá)</option>}
              {pages.map((page) => (
                <option key={page.slug} value={page.slug}>
                  {page.title}
                  {page.published ? "" : " (nháp)"}
                </option>
              ))}
            </select>
          </>
        ) : (
          <>
            <label htmlFor={`${id}-url`} className="block text-xs font-medium text-foreground/70">
              URL
            </label>
            <input
              id={`${id}-url`}
              value={item.url}
              onChange={(event) => onChange({ url: event.target.value })}
              placeholder="https://... hoặc /duong-dan"
              autoComplete="off"
              className={`mt-1 ${inputClasses}`}
            />
          </>
        )}
      </div>
      <div className="flex items-center gap-1">
        <label className="mr-2 flex items-center gap-2 text-sm whitespace-nowrap">
          <input
            type="checkbox"
            checked={item.newTab}
            onChange={(event) => onChange({ newTab: event.target.checked })}
            className="size-4"
          />
          Mở tab mới
        </label>
        <Button variant="ghost" size="sm" aria-label={`Đưa mục ${index + 1} lên`} disabled={index === 0} onClick={() => onMove(-1)}>
          <ArrowUp className="size-4" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Đưa mục ${index + 1} xuống`}
          disabled={index === count - 1}
          onClick={() => onMove(1)}
        >
          <ArrowDown className="size-4" aria-hidden />
        </Button>
        <Button variant="ghost" size="sm" aria-label={`Xoá mục ${index + 1}`} onClick={onRemove}>
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>
    </li>
  );
}

/** Both menus in one form: items are edited in place and saved together. */
export function MenuEditor({ initialMenus, pages }: { initialMenus: SiteMenus; pages: PageOption[] }) {
  const [menus, setMenus] = useState<Record<MenuName, DraftItem[]>>(() => ({
    header: initialMenus.header.map((item, index) => toDraft(item, index)),
    footer: initialMenus.footer.map((item, index) => toDraft(item, index)),
  }));
  const [result, setResult] = useState<{ ok: true } | { ok: false; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function update(name: MenuName, change: (items: DraftItem[]) => DraftItem[]) {
    setMenus((current) => ({ ...current, [name]: change(current[name]) }));
    setResult(null);
  }

  function save() {
    startTransition(async () => {
      try {
        setResult(await saveMenusAction({ header: menus.header.map(toItem), footer: menus.footer.map(toItem) }));
      } catch {
        setResult({ ok: false, message: "Không lưu được menu. Vui lòng thử lại." });
      }
    });
  }

  return (
    <div className="mt-6 max-w-5xl space-y-8">
      {MENUS.map(({ name, title }) => {
        const items = menus[name];
        return (
          <section key={name} aria-labelledby={`menu-${name}`}>
            <h2 id={`menu-${name}`} className="text-lg font-semibold">
              {title}
            </h2>
            {items.length === 0 ? (
              <p className="mt-2 text-sm text-foreground/60">Chưa có mục nào.</p>
            ) : (
              <ol className="mt-3 space-y-2">
                {items.map((item, index) => (
                  <MenuItemRow
                    key={item.key}
                    menuName={name}
                    item={item}
                    index={index}
                    count={items.length}
                    pages={pages}
                    onChange={(patch) =>
                      update(name, (list) => list.map((entry) => (entry.key === item.key ? { ...entry, ...patch } : entry)))
                    }
                    onMove={(offset) =>
                      update(name, (list) => {
                        const next = [...list];
                        [next[index], next[index + offset]] = [next[index + offset], next[index]];
                        return next;
                      })
                    }
                    onRemove={() => update(name, (list) => list.filter((entry) => entry.key !== item.key))}
                  />
                ))}
              </ol>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              disabled={items.length >= MAX_MENU_ITEMS}
              onClick={() =>
                update(name, (list) => [
                  ...list,
                  { key: Math.max(-1, ...list.map((entry) => entry.key)) + 1, label: "", type: MENU_ITEM_TYPE.PAGE, pageSlug: "", url: "", newTab: false },
                ])
              }
            >
              <Plus className="size-4" aria-hidden />
              Thêm mục
            </Button>
            {items.length >= MAX_MENU_ITEMS && (
              <p className="mt-1 text-xs text-foreground/60">Mỗi menu tối đa {MAX_MENU_ITEMS} mục.</p>
            )}
          </section>
        );
      })}

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={isPending}>
          {isPending ? "Đang lưu..." : "Lưu menu"}
        </Button>
        {result?.ok && !isPending && (
          <p role="status" className="text-sm text-green-700 dark:text-green-400">
            Đã lưu.
          </p>
        )}
        {result && !result.ok && !isPending && (
          <p role="alert" className="text-sm text-red-600">
            {result.message}
          </p>
        )}
      </div>
    </div>
  );
}
