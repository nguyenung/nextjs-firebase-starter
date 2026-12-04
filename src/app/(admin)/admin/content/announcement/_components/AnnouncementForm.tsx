"use client";

import { useActionState, useState } from "react";

import { AnnouncementContent } from "@/components/AnnouncementContent";
import { Button } from "@/components/Button";
import { ANNOUNCEMENT_COLORS, announcementColorClasses } from "@/lib/announcement-colors";
import {
  ANNOUNCEMENT_LINK_LABEL_MAX_LENGTH,
  ANNOUNCEMENT_MESSAGE_MAX_LENGTH,
  type AnnouncementColor,
} from "@/lib/db/types";

import { saveAnnouncementAction, type AnnouncementFormState, type AnnouncementFormValues } from "../_lib/actions";

const inputClasses = "mt-1 w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm";

/** The inputs and a live preview; remounted with the submitted values after each save. */
function Fields({ values }: { values: AnnouncementFormValues }) {
  const [message, setMessage] = useState(values.message);
  const [linkUrl, setLinkUrl] = useState(values.linkUrl);
  const [linkLabel, setLinkLabel] = useState(values.linkLabel);
  const [color, setColor] = useState(values.color);

  return (
    <>
      <div>
        <label htmlFor="message" className="block text-sm font-medium">
          Nội dung
        </label>
        <textarea
          id="message"
          name="message"
          required
          rows={2}
          maxLength={ANNOUNCEMENT_MESSAGE_MAX_LENGTH}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className={inputClasses}
        />
        <p className="mt-1 text-xs text-foreground/60">
          Một dòng chữ, tối đa {ANNOUNCEMENT_MESSAGE_MAX_LENGTH} ký tự ({message.trim().length}/{ANNOUNCEMENT_MESSAGE_MAX_LENGTH}).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div>
          <label htmlFor="linkUrl" className="block text-sm font-medium">
            Link (không bắt buộc)
          </label>
          <input
            id="linkUrl"
            name="linkUrl"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            placeholder="https://... hoặc /duong-dan"
            autoComplete="off"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="linkLabel" className="block text-sm font-medium">
            Chữ trên link
          </label>
          <input
            id="linkLabel"
            name="linkLabel"
            maxLength={ANNOUNCEMENT_LINK_LABEL_MAX_LENGTH}
            value={linkLabel}
            onChange={(event) => setLinkLabel(event.target.value)}
            placeholder="Xem thêm"
            className={inputClasses}
          />
        </div>
      </div>

      <fieldset>
        <legend className="block text-sm font-medium">Màu nền</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.entries(ANNOUNCEMENT_COLORS) as [AnnouncementColor, { label: string; className: string }][]).map(
            ([value, { label, className }]) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-foreground/15 py-1.5 pr-3 pl-1.5 text-sm has-checked:border-foreground has-focus-visible:outline-2"
              >
                <input
                  type="radio"
                  name="color"
                  value={value}
                  checked={color === value}
                  onChange={() => setColor(value)}
                  className="sr-only"
                />
                <span className={`size-5 rounded ring-1 ring-foreground/20 ${className}`} aria-hidden />
                {label}
              </label>
            ),
          )}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="startsAt" className="block text-sm font-medium">
            Bắt đầu (giờ Việt Nam)
          </label>
          <input id="startsAt" name="startsAt" type="datetime-local" defaultValue={values.startsAt} className={inputClasses} />
        </div>
        <div>
          <label htmlFor="endsAt" className="block text-sm font-medium">
            Kết thúc (giờ Việt Nam)
          </label>
          <input id="endsAt" name="endsAt" type="datetime-local" defaultValue={values.endsAt} className={inputClasses} />
        </div>
      </div>
      <p className="-mt-3 text-xs text-foreground/60">Bỏ trống để hiện ngay và không tự tắt.</p>

      <label className="flex gap-3">
        <input type="checkbox" name="enabled" defaultChecked={values.enabled} className="mt-1 size-4" />
        <span>
          <span className="block text-sm font-medium">Bật thông báo</span>
          <span className="block text-xs text-foreground/60">Khách đóng thông báo thì không thấy lại, cho đến khi thông báo được sửa.</span>
        </span>
      </label>

      <div>
        <span className="block text-sm font-medium">Xem trước</span>
        <div className="mt-1 overflow-hidden rounded-md border border-foreground/15">
          <div className={`flex items-center px-4 py-2 text-sm ${announcementColorClasses(color)}`}>
            {message.trim() ? (
              <AnnouncementContent message={message.trim()} linkUrl={linkUrl.trim() || null} linkLabel={linkLabel.trim() || null} />
            ) : (
              <p className="flex-1 text-center opacity-60">Nội dung thông báo</p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export function AnnouncementForm({ initialValues }: { initialValues: AnnouncementFormValues }) {
  const [state, formAction, isPending] = useActionState<AnnouncementFormState, FormData>(saveAnnouncementAction, {
    status: "idle",
  });
  // Remounted with the submitted values after each action, so a rejected save keeps the input
  const values = state.status === "idle" ? initialValues : state.values;
  const formKey = state.status === "idle" ? "initial" : JSON.stringify(state.values);

  return (
    <form key={formKey} action={formAction} className="mt-6 max-w-3xl space-y-5">
      <Fields values={values} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Đang lưu..." : "Lưu thông báo"}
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
