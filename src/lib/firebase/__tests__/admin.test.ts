import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getServerEnv } from "@/lib/env/server";
import { getAdminApp } from "@/lib/firebase/admin";

vi.mock("firebase-admin/app", () => ({
  cert: vi.fn((serviceAccount: unknown) => ({ __credential: serviceAccount })),
  getApp: vi.fn(),
  getApps: vi.fn(),
  initializeApp: vi.fn(),
}));
vi.mock("@/lib/env/server", () => ({ getServerEnv: vi.fn() }));

// Delivery flags are irrelevant here; the parsed env always has them
const DELIVERY_FLAGS = { EMAIL_DELIVERY_ENABLED: false, TELEGRAM_DELIVERY_ENABLED: false };

const REAL_PROJECT_ENV = {
  ...DELIVERY_FLAGS,
  FIREBASE_PROJECT_ID: "demo-project",
  FIREBASE_CLIENT_EMAIL: "sa@demo-project.iam.gserviceaccount.com",
  FIREBASE_PRIVATE_KEY: "private-key",
};

const existingApp = { name: "[DEFAULT]" };
const newApp = { name: "new" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getApp).mockReturnValue(existingApp as ReturnType<typeof getApp>);
  vi.mocked(initializeApp).mockReturnValue(newApp as ReturnType<typeof initializeApp>);
  vi.mocked(getServerEnv).mockReturnValue(REAL_PROJECT_ENV);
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

  it("initializes without credentials when using the emulator", () => {
    vi.mocked(getApps).mockReturnValue([]);
    vi.mocked(getServerEnv).mockReturnValue({
      ...DELIVERY_FLAGS,
      FIREBASE_PROJECT_ID: "demo-project",
      FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
    });

    getAdminApp();

    expect(initializeApp).toHaveBeenCalledWith({ projectId: "demo-project" });
    expect(cert).not.toHaveBeenCalled();
  });

  it("reuses an existing app instead of initializing twice", () => {
    vi.mocked(getApps).mockReturnValue([existingApp] as ReturnType<typeof getApps>);

    expect(getAdminApp()).toBe(existingApp);
    expect(initializeApp).not.toHaveBeenCalled();
  });
});
