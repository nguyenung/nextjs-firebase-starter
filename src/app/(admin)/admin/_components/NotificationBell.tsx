"use client";

import { collection, limit, onSnapshot, orderBy, query, type Timestamp } from "firebase/firestore";
import { Bell, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { ADMIN_NOTIFICATION_TYPE, ORDER_STATUS } from "@/lib/db/types";
import { getClientDb } from "@/lib/firebase/client";
import { formatVnd } from "@/lib/format";

import { markNotificationsRead } from "../_lib/actions";

/** The fields this listener reads (client SDK types stay separate from the server's). */
type Notice = {
  id: string;
  type: string;
  amount: number;
  orderCode: string | null;
  orderStatus: string | null;
  customer: string | null;
  createdAt: Timestamp;
};

const RECENT_LIMIT = 10;
const TOAST_MS = 6000;

const STATUS_LABELS: Record<string, string> = {
  [ORDER_STATUS.PAID]: "Hoàn thành",
  [ORDER_STATUS.PARTIAL]: "Thanh toán 1 phần",
  [ORDER_STATUS.OVERPAID]: "Chuyển dư",
};

function describe(notice: Notice): { title: string; detail: string; href: string | null } {
  if (notice.type === ADMIN_NOTIFICATION_TYPE.PAYMENT_UNMATCHED) {
    return {
      title: `Tiền vào không khớp đơn: ${formatVnd(notice.amount)}`,
      detail: notice.orderCode ? `Mã trong nội dung: ${notice.orderCode}` : "Không có mã đơn trong nội dung",
      // Notice ids are `payment_<sepayId>`
      href: `/admin/transactions/${notice.id.replace(/^payment_/, "")}`,
    };
  }
  return {
    title: `Đã nhận ${formatVnd(notice.amount)}`,
    detail: [notice.orderCode, notice.orderStatus && STATUS_LABELS[notice.orderStatus], notice.customer]
      .filter(Boolean)
      .join(" · "),
    href: notice.orderCode ? `/admin/orders/${notice.orderCode}` : null,
  };
}

const relativeFormatter = new Intl.RelativeTimeFormat("vi", { numeric: "auto" });

function timeAgo(date: Date): string {
  const minutes = Math.round((date.getTime() - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return relativeFormatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relativeFormatter.format(hours, "hour");
  return relativeFormatter.format(Math.round(hours / 24), "day");
}

/**
 * Bell with the unread count and the latest notices, fed in realtime by the client SDK (rules let
 * only admins read `adminNotifications`). Opening it marks everything read. A notice that arrives
 * while the page is open also shows as a toast.
 */
export function NotificationBell({ initialReadAt }: { initialReadAt: number | null }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [readAt, setReadAt] = useState(initialReadAt ?? 0);
  // Read marker when the panel opened, so the notices that were new stay highlighted while it is open
  const [highlightAfter, setHighlightAfter] = useState(0);
  const [open, setOpen] = useState(false);
  const [toasts, setToasts] = useState<Notice[]>([]);
  const [failed, setFailed] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isFirstSnapshot = true;
    const recent = query(collection(getClientDb(), "adminNotifications"), orderBy("createdAt", "desc"), limit(RECENT_LIMIT));

    return onSnapshot(
      recent,
      (snapshot) => {
        setNotices(snapshot.docs.map((doc) => ({ ...(doc.data() as Omit<Notice, "id">), id: doc.id })));
        // The first snapshot is what already existed; only later additions are news
        if (!isFirstSnapshot) {
          const added = snapshot
            .docChanges()
            .filter((change) => change.type === "added")
            .map((change) => ({ ...(change.doc.data() as Omit<Notice, "id">), id: change.doc.id }));
          if (added.length > 0) setToasts((current) => [...added, ...current]);
        }
        isFirstSnapshot = false;
      },
      (error) => {
        console.error("[admin] Notification listener failed:", error);
        setFailed(true);
      },
    );
  }, []);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setTimeout(() => setToasts((current) => current.slice(0, -1)), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toasts]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const unread = notices.filter((notice) => notice.createdAt.toMillis() > readAt).length;

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setHighlightAfter(readAt);
    setOpen(true);
    if (unread > 0) {
      setReadAt(Date.now());
      markNotificationsRead()
        .then(setReadAt)
        .catch((error: unknown) => console.error("[admin] Marking notifications read failed:", error));
    }
  }

  return (
    <>
      <div ref={panelRef} className="relative">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
          className="relative flex size-9 items-center justify-center rounded-md hover:bg-foreground/5"
        >
          <Bell className="size-5" aria-hidden />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
              {unread >= RECENT_LIMIT ? "9+" : unread}
            </span>
          )}
        </button>

        {open && (
          <div className="absolute right-0 z-20 mt-2 w-80 rounded-lg border border-foreground/15 bg-background shadow-lg">
            <p className="border-b border-foreground/10 px-4 py-2 text-sm font-semibold">Thông báo</p>
            {failed ? (
              <p className="px-4 py-3 text-sm text-red-600">Không tải được thông báo. Hãy tải lại trang.</p>
            ) : notices.length === 0 ? (
              <p className="px-4 py-3 text-sm text-foreground/70">Chưa có thông báo nào.</p>
            ) : (
              <ul className="max-h-96 divide-y divide-foreground/10 overflow-y-auto">
                {notices.map((notice) => {
                  const { title, detail, href } = describe(notice);
                  const isNew = notice.createdAt.toMillis() > highlightAfter;
                  const body = (
                    <>
                      <p className="flex items-center gap-2 font-medium">
                        {isNew && <span className="size-2 shrink-0 rounded-full bg-blue-600" aria-label="Mới" />}
                        {title}
                      </p>
                      <p className="mt-0.5 text-xs text-foreground/60">{detail}</p>
                      <p className="mt-0.5 text-xs text-foreground/50">{timeAgo(notice.createdAt.toDate())}</p>
                    </>
                  );
                  return (
                    <li key={notice.id} className={`text-sm ${isNew ? "bg-blue-600/5" : ""}`}>
                      {href ? (
                        <Link href={href} onClick={() => setOpen(false)} className="block px-4 py-2 hover:bg-foreground/5">
                          {body}
                        </Link>
                      ) : (
                        <div className="px-4 py-2">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="pointer-events-none fixed right-4 bottom-4 z-30 flex w-80 flex-col gap-2" aria-live="polite">
        {toasts.map((notice) => {
          const { title, detail, href } = describe(notice);
          return (
            <div
              key={notice.id}
              className="pointer-events-auto flex gap-3 rounded-lg border border-foreground/15 bg-background p-3 text-sm shadow-lg"
            >
              <Bell className="mt-0.5 size-4 shrink-0 text-blue-600" aria-hidden />
              <div className="flex-1">
                {href ? (
                  <Link href={href} className="font-medium hover:underline">
                    {title}
                  </Link>
                ) : (
                  <p className="font-medium">{title}</p>
                )}
                <p className="mt-0.5 text-xs text-foreground/60">{detail}</p>
              </div>
              <button
                type="button"
                onClick={() => setToasts((current) => current.filter((toast) => toast.id !== notice.id))}
                aria-label="Đóng"
                className="self-start text-foreground/50 hover:text-foreground"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
