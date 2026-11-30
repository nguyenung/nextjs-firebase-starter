"use client";

import { useActionState } from "react";

import { Button } from "@/components/Button";

import { saveSiteSettings, type SettingsFormState } from "../_lib/actions";

type Props = {
  sendUserPaymentEmail: boolean;
  sendAdminPaymentMessage: boolean;
};

const SWITCHES = [
  {
    name: "sendUserPaymentEmail",
    label: "Gửi email cho khách khi nhận được thanh toán",
    hint: "Email tới địa chỉ của tài khoản đặt đơn.",
  },
  {
    name: "sendAdminPaymentMessage",
    label: "Gửi tin nhắn Telegram cho admin khi nhận được thanh toán",
    hint: "Tin nhắn tới chat admin cấu hình trong TELEGRAM_CHAT_ID.",
  },
] as const;

export function SettingsForm(settings: Props) {
  const [state, formAction, isPending] = useActionState<SettingsFormState, FormData>(saveSiteSettings, {
    status: "idle",
  });

  return (
    <form action={formAction} className="mt-6 max-w-xl space-y-4">
      <fieldset className="space-y-4 rounded-lg border border-foreground/15 p-5">
        <legend className="px-1 font-semibold">Thông báo thanh toán</legend>
        {SWITCHES.map(({ name, label, hint }) => (
          <label key={name} className="flex gap-3">
            <input type="checkbox" name={name} defaultChecked={settings[name]} className="mt-1 size-4" />
            <span>
              <span className="block text-sm font-medium">{label}</span>
              <span className="block text-xs text-foreground/60">{hint}</span>
            </span>
          </label>
        ))}
        <p className="text-xs text-foreground/60">
          Áp dụng cho các khoản thanh toán nhận được sau khi lưu. Khi tắt delivery trong env, thông báo chỉ chạy dry-run.
        </p>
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
