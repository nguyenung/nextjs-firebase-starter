"use client";

import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { createSession, endSession, getSessionStatus } from "@/lib/auth/actions";
import { getAuthErrorMessage } from "@/lib/auth/error-messages";
import { getClientAuth } from "@/lib/firebase/client";

type AuthContextValue = {
  user: User | null;
  /** Whether to show admin links; the server enforces access on its own. */
  isAdmin: boolean;
  isLoading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const SESSION_ERROR = "Không thể tạo phiên đăng nhập. Vui lòng thử lại.";

type ServerSession = { ok: boolean; isAdmin: boolean };

/**
 * Makes sure the server session cookie belongs to the signed-in Firebase user, and reports
 * whether that user is an admin. Sends the ID token only when the cookie is missing, expired,
 * or for another user.
 */
async function ensureServerSession(user: User): Promise<ServerSession> {
  const status = await getSessionStatus();
  if (status.userId === user.uid) return { ok: true, isAdmin: status.isAdmin };

  const result = await createSession(await user.getIdToken());
  if (!result.success) return { ok: false, isAdmin: false };
  // The role is read once the session exists; a new user is never an admin, so this rarely matters
  return { ok: true, isAdmin: (await getSessionStatus()).isAdmin };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isActive = true;

    const unsubscribe = onAuthStateChanged(getClientAuth(), async (nextUser) => {
      // Publish the user only after the session cookie exists, so server actions
      // called right after sign-in are already authenticated.
      let session: ServerSession = { ok: true, isAdmin: false };
      if (nextUser) {
        session = await ensureServerSession(nextUser).catch((sessionError: unknown) => {
          console.error("[auth] Session sync failed:", sessionError);
          return { ok: false, isAdmin: false };
        });
        if (!isActive) return;
        if (!session.ok) setError(SESSION_ERROR);
      }

      setIsAdmin(session.isAdmin);
      setUser(nextUser);
      setIsLoading(false);
    });

    return () => {
      isActive = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await signInWithPopup(getClientAuth(), provider);
    } catch (nextError) {
      setError(getAuthErrorMessage(nextError));
    }
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    try {
      // Clear the server session first so a failure cannot leave the cookie behind
      await endSession();
      await firebaseSignOut(getClientAuth());
    } catch (nextError) {
      setError(getAuthErrorMessage(nextError));
    }
  }, []);

  const value = useMemo(
    () => ({ user, isAdmin, isLoading, error, signInWithGoogle, signOut }),
    [user, isAdmin, isLoading, error, signInWithGoogle, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
