import { FieldValue } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_SITE_SETTINGS, getSiteSettings, updateSiteSettings } from "@/lib/db/settings-repository";
import { getAdminDb } from "@/lib/firebase/admin";

vi.mock("@/lib/firebase/admin", () => ({ getAdminDb: vi.fn() }));

const docRef = { get: vi.fn(), set: vi.fn() };
const collection = { doc: vi.fn(() => docRef) };
const db = { collection: vi.fn(() => collection) };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAdminDb).mockReturnValue(db as unknown as ReturnType<typeof getAdminDb>);
});

describe("getSiteSettings", () => {
  it("reads settings/site", async () => {
    docRef.get.mockResolvedValue({
      data: () => ({ sendUserPaymentEmail: false, sendAdminPaymentMessage: true, updatedAt: "ignored" }),
    });

    await expect(getSiteSettings()).resolves.toEqual({
      sendUserPaymentEmail: false,
      sendAdminPaymentMessage: true,
    });
    expect(db.collection).toHaveBeenCalledWith("settings");
    expect(collection.doc).toHaveBeenCalledWith("site");
  });

  it("returns the defaults before the document exists", async () => {
    docRef.get.mockResolvedValue({ data: () => undefined });

    await expect(getSiteSettings()).resolves.toEqual(DEFAULT_SITE_SETTINGS);
  });

  it("falls back to the default for missing or non-boolean fields", async () => {
    docRef.get.mockResolvedValue({ data: () => ({ sendUserPaymentEmail: "no" }) });

    await expect(getSiteSettings()).resolves.toEqual(DEFAULT_SITE_SETTINGS);
  });
});

describe("updateSiteSettings", () => {
  it("merges the patch and refreshes updatedAt", async () => {
    await updateSiteSettings({ sendAdminPaymentMessage: false });

    expect(docRef.set).toHaveBeenCalledWith(
      { sendAdminPaymentMessage: false, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  });
});
