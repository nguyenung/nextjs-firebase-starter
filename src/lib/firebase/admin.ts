import "server-only";

import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

import { getServerEnv } from "@/lib/env/server";

/**
 * Admin app, initialized on first use so importing this module (for example during
 * `next build`) needs no credentials. Reuses the existing app after dev hot reloads.
 */
export function getAdminApp(): App {
  if (getApps().length > 0) return getApp();

  const env = getServerEnv();
  // The emulators accept any project without credentials; the SDK finds them via *_EMULATOR_HOST
  if (env.FIRESTORE_EMULATOR_HOST) {
    return initializeApp({ projectId: env.FIREBASE_PROJECT_ID });
  }

  return initializeApp({
    projectId: env.FIREBASE_PROJECT_ID,
    credential: cert({
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY,
    }),
  });
}

/** Firestore with admin rights: bypasses security rules. Use only from repositories in `src/lib/db`. */
export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp());
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}
