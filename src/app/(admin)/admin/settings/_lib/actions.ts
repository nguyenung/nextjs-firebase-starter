"use server";

import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { updateSiteSettings } from "@/lib/db/settings-repository";

export type SettingsFormState = { status: "idle" } | { status: "saved" } | { status: "error"; message: string };

// An unchecked checkbox is left out of the form data; a checked one sends "on"
const checkbox = z
  .literal("on")
  .nullable()
  .transform((value) => value === "on");

const settingsSchema = z.object({
  sendUserPaymentEmail: checkbox,
  sendAdminPaymentMessage: checkbox,
});

/** Saves the site settings form. Admins only; every field is written, so unchecked means off. */
export async function saveSiteSettings(_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  await requireAdmin();

  const parsed = settingsSchema.safeParse({
    sendUserPaymentEmail: formData.get("sendUserPaymentEmail"),
    sendAdminPaymentMessage: formData.get("sendAdminPaymentMessage"),
  });
  if (!parsed.success) return { status: "error", message: "Dữ liệu không hợp lệ." };

  try {
    await updateSiteSettings(parsed.data);
    return { status: "saved" };
  } catch (error) {
    console.error("[admin/settings] Save failed:", error);
    return { status: "error", message: "Không lưu được cài đặt. Vui lòng thử lại." };
  }
}
