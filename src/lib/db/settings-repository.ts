import "server-only";

import { FieldValue } from "firebase-admin/firestore";

import type { SiteSettings } from "@/lib/db/types";
import { getAdminDb } from "@/lib/firebase/admin";

const SETTINGS_COLLECTION = "settings";
const SITE_SETTINGS_ID = "site";

/** Used until an admin saves the settings, and for any field missing from the document. */
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  sendUserPaymentEmail: true,
  sendAdminPaymentMessage: true,
};

function siteSettingsRef() {
  return getAdminDb().collection(SETTINGS_COLLECTION).doc(SITE_SETTINGS_ID);
}

export async function getSiteSettings(): Promise<SiteSettings> {
  const data = (await siteSettingsRef().get()).data();

  return {
    sendUserPaymentEmail: readBoolean(data?.sendUserPaymentEmail, DEFAULT_SITE_SETTINGS.sendUserPaymentEmail),
    sendAdminPaymentMessage: readBoolean(
      data?.sendAdminPaymentMessage,
      DEFAULT_SITE_SETTINGS.sendAdminPaymentMessage,
    ),
  };
}

/** Merges the given fields into `settings/site`, creating the document on first save. */
export async function updateSiteSettings(patch: Partial<SiteSettings>): Promise<void> {
  await siteSettingsRef().set({ ...patch, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}
