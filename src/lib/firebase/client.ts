import "client-only";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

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

export function getClientAuth(): Auth {
  return getAuth(getClientApp());
}

/**
 * Client Firestore, restricted by security rules. Use it only for the realtime order-status
 * listener on the payment page; all other reads and writes go through the server.
 */
export function getClientDb(): Firestore {
  return getFirestore(getClientApp());
}
