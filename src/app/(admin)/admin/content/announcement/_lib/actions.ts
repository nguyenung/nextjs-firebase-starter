"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";

import { ANNOUNCEMENT_CACHE_TAG } from "@/lib/announcement";
import { requireAdmin } from "@/lib/auth/guards";
import { saveAnnouncement, type AnnouncementFields } from "@/lib/db/announcement-repository";
import {
  ANNOUNCEMENT_COLOR,
  ANNOUNCEMENT_LINK_LABEL_MAX_LENGTH,
  ANNOUNCEMENT_MESSAGE_MAX_LENGTH,
} from "@/lib/db/types";
import { isAllowedMenuUrl } from "@/lib/menu-links";

import { endsAfterStart, vietnamDateTimeField } from "../../../_lib/form-fields";

/** What the admin typed, sent back with an error so the form keeps it. */
export type AnnouncementFormValues = {
  message: string;
  linkUrl: string;
  linkLabel: string;
  enabled: boolean;
  /** An ANNOUNCEMENT_COLOR value. */
  color: string;
  /** datetime-local values in Vietnam time; "" for no bound. */
  startsAt: string;
  endsAt: string;
};

export type AnnouncementFormState =
  | { status: "idle" }
  | { status: "saved"; values: AnnouncementFormValues }
  | { status: "error"; message: string; values: AnnouncementFormValues };

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === "" ? null : value));

const announcementSchema = z
  .object({
    message: z
      .string()
      .trim()
      // One line of plain text: line breaks from a paste become spaces
      .transform((value) => value.replace(/\s+/g, " "))
      .pipe(
        z
          .string()
          .min(1, "Nhập nội dung thông báo.")
          .max(ANNOUNCEMENT_MESSAGE_MAX_LENGTH, `Nội dung tối đa ${ANNOUNCEMENT_MESSAGE_MAX_LENGTH} ký tự.`),
      ),
    linkUrl: z
      .string()
      .trim()
      .refine((url) => url === "" || isAllowedMenuUrl(url), "Link phải bắt đầu bằng http://, https:// hoặc /.")
      .transform((url) => (url === "" ? null : url)),
    linkLabel: optionalText(ANNOUNCEMENT_LINK_LABEL_MAX_LENGTH, `Chữ trên link tối đa ${ANNOUNCEMENT_LINK_LABEL_MAX_LENGTH} ký tự.`),
    enabled: z.boolean(),
    color: z.enum(ANNOUNCEMENT_COLOR, "Màu nền không hợp lệ."),
    startsAt: vietnamDateTimeField("Thời điểm bắt đầu"),
    endsAt: vietnamDateTimeField("Thời điểm kết thúc", { end: true }),
  })
  .transform((input, ctx): AnnouncementFields => {
    if (input.startsAt && input.endsAt && !endsAfterStart(input.startsAt, input.endsAt)) {
      ctx.addIssue({ code: "custom", message: "Thời điểm kết thúc phải sau thời điểm bắt đầu." });
      return z.NEVER;
    }
    // A label without a link would show nothing
    return { ...input, linkLabel: input.linkUrl ? input.linkLabel : null };
  });

function readValues(formData: FormData): AnnouncementFormValues {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    message: text("message"),
    linkUrl: text("linkUrl"),
    linkLabel: text("linkLabel"),
    // An unchecked checkbox is left out of the form data
    enabled: formData.get("enabled") === "on",
    color: text("color"),
    startsAt: text("startsAt"),
    endsAt: text("endsAt"),
  };
}

/** Replaces the announcement bar. Admins only. */
export async function saveAnnouncementAction(
  _previous: AnnouncementFormState,
  formData: FormData,
): Promise<AnnouncementFormState> {
  await requireAdmin();

  const values = readValues(formData);
  const parsed = announcementSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.", values };
  }

  try {
    await saveAnnouncement(parsed.data);
  } catch (error) {
    console.error("[admin/announcement] Save failed:", error);
    return { status: "error", message: "Không lưu được thông báo. Vui lòng thử lại.", values };
  }

  updateTag(ANNOUNCEMENT_CACHE_TAG);
  // Re-render the page, so the status shows what was saved
  refresh();
  return { status: "saved", values };
}
