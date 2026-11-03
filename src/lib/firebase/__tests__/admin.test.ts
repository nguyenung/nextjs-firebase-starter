import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getAdminApp } from "@/lib/firebase/admin";

vi.mock("firebase-admin/app", () => ({
  cert: vi.fn((serviceAccount: unknown) => ({ __credential: serviceAccount })),
  getApp: vi.fn(),
  getApps: vi.fn(),
  initializeApp: vi.fn(),
}));
vi.mock("@/lib/env/server", () => ({
  getServerEnv: () => ({
    FIREBASE_PROJECT_ID: "demo-project",
    FIREBASE_CLIENT_EMAIL: "sa@demo-project.iam.gserviceaccount.com",
    FIREBASE_PRIVATE_KEY: "private-key",
  }),
}));

const existingApp = { name: "[DEFAULT]" };
const newApp = { name: "new" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getApp).mockReturnValue(existingApp as ReturnType<typeof getApp>);
  vi.mocked(initializeApp).mockReturnValue(newApp as ReturnType<typeof initializeApp>);
});

describe("getAdminApp", () => {
  it("initializes the app with the service account from env", () => {
    vi.mocked(getApps).mockReturnValue([]);

    expect(getAdminApp()).toBe(newApp);
    expect(cert).toHaveBeenCalledWith({
      projectId: "demo-project",
      clientEmail: "sa@demo-project.iam.gserviceaccount.com",
      privateKey: "private-key",
    });
    expect(initializeApp).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "demo-project" }),
    );
  });

  it("reuses an existing app instead of initializing twice", () => {
    vi.mocked(getApps).mockReturnValue([existingApp] as ReturnType<typeof getApps>);

    expect(getAdminApp()).toBe(existingApp);
    expect(initializeApp).not.toHaveBeenCalled();
  });
});
