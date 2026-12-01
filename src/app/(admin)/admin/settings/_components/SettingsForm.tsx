"use client";

import { TriangleAlert } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/Button";
import { NOTIFICATION_CHANNEL } from "@/lib/db/types";
import type { DryRunChannels } from "@/lib/notifications/processor";

import { saveSiteSettings, type SettingsFormState } from "../_lib/actions";

type Props = {
  sendUserPaymentEmail: boolean;
  sendAdminPaymentMessage: boolean;
  /** Channels this environment only renders instead of sending; flagged next to their switch. */
  dryRun: DryRunChannels;
};

const SWITCHES = [
  {
    name: "sendUserPaymentEmail",
    label: "Gửi email cho khách khi nhận được thanh toán",
    hint: "Email tới địa chỉ của tài khoản đặt đơn.",
    channel: NOTIFICATION_CHANNEL.EMAIL,
    dryRunNotice: "Môi trường này đang chạy dry-run cho email (EMAIL_DELIVERY_ENABLED tắt): email được tạo nhưng không gửi thật.",
  },
  {
    name: "sendAdminPaymentMessage",
    label: "Gửi tin nhắn Telegram cho admin khi nhận được thanh toán",
    hint: "Tin nhắn tới chat admin cấu hình trong TELEGRAM_CHAT_ID.",
    channel: NOTIFICATION_CHANNEL.MESSAGE,
    dryRunNotice:
      "Môi trường này đang chạy dry-run cho Telegram (TELEGRAM_DELIVERY_ENABLED tắt): tin nhắn được tạo nhưng không gửi thật.",
  },
] as const;

export function SettingsForm({ dryRun, ...settings }: Props) {
  const [state, formAction, isPending] = useActionState<SettingsFormState, FormData>(saveSiteSettings, {
    status: "idle",
  });

  return (
    <form action={formAction} className="mt-6 max-w-xl space-y-4">
      <fieldset className="space-y-4 rounded-lg border border-foreground/15 p-5">
        <legend className="px-1 font-semibold">Thông báo thanh toán</legend>
        {SWITCHES.map(({ name, label, hint, channel, dryRunNotice }) => (
          <div key={name}>
            <label className="flex gap-3">
              <input type="checkbox" name={name} defaultChecked={settings[name]} className="mt-1 size-4" />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-foreground/60">{hint}</span>
              </span>
            </label>
            {dryRun[channel] && (
              <p className="mt-2 ml-7 flex gap-1.5 rounded-md bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300">
                <TriangleAlert className="size-4 shrink-0" aria-hidden />
                {dryRunNotice}
              </p>
            )}
          </div>
        ))}
        <p className="text-xs text-foreground/60">Áp dụng cho các khoản thanh toán nhận được sau khi lưu.</p>
      </fieldset>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Đang lưu..." : "Lưu cài đặt"}
        </Button>
        {state.status === "saved" && !isPending && (
          <p role="status" className="text-sm text-green-700 dark:text-green-400">
            Đã lưu.
          </p>
        )}
        {state.status === "error" && !isPending && (
          <p role="alert" className="text-sm text-red-600">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
