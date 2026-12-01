import "client-only";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";

import { getClientEnv } from "@/lib/env/client";

export function getClientApp(): FirebaseApp {
  if (getApps().length > 0) return getApp();

  const env = getClientEnv();
  return initializeApp({
    apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });
}

let clientAuth: Auth | undefined;

export function getClientAuth(): Auth {
  if (!clientAuth) {
    clientAuth = getAuth(getClientApp());
    const emulatorHost = getClientEnv().NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
    // Must be connected once, before the first auth call
    if (emulatorHost) connectAuthEmulator(clientAuth, `http://${emulatorHost}`, { disableWarnings: true });
  }
  return clientAuth;
}

let clientDb: Firestore | undefined;

/**
 * Client Firestore, restricted by security rules. Use it only for the realtime listeners: order
 * status on the payment page and admin notifications in the admin area. All other reads and
 * writes go through the server.
 */
export function getClientDb(): Firestore {
  if (!clientDb) {
    clientDb = getFirestore(getClientApp());
    const emulatorHost = getClientEnv().NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST;
    if (emulatorHost) {
      const [host, port] = emulatorHost.split(":");
      connectFirestoreEmulator(clientDb, host, Number(port));
    }
  }
  return clientDb;
}
