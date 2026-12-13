import type { User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { AuthState, Profile } from "@/features/auth/types";
import { clearUserOutbox, isOfflineOrNetworkError } from "@/features/messages/lib/outbox";
import { clearDevicePushSubscription } from "@/pwa/usePushSubscription";
import {
  AuthError,
  authApi,
  getAccessToken,
  getSessionSnapshot,
  logoutSession,
  refreshSession,
  SESSION_EXPIRED,
  SESSION_REVOKED,
  setAccessToken,
  settleBeforeSignOut,
  subscribeSession,
} from "./auth";
import { publishSignedIn, subscribeToSignedIn } from "./auth-sync";
import { getDeviceName, getOrCreateDeviceFingerprint, shouldKickDevice } from "./devices";
import { detectDeviceLanguage, readStoredLanguage } from "./language";
import {
  clearOfflineSessionHint,
  readOfflineSessionHint,
  writeOfflineSessionHint,
} from "./message-cache";
import { clearAllUserData } from "./offline-db";
import { unsubscribeFromPush } from "./push";
import { supabase } from "./supabase";

const AuthContext = createContext<AuthState | null>(null);
const AUTH_RECHECK_THROTTLE_MS = 2_000;
export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider missing");
  return auth;
}
export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setExpired] = useState(false);
  const [sessionRevoked, setRevoked] = useState(false);
  const [offlineHydrated, setOfflineHydrated] = useState(false);
  const sequence = useRef(0);
  const hadSession = useRef(false);
  const wasMfaRequired = useRef(false);
  const refreshUser = useCallback(async () => {
    await refreshSession();
  }, []);
  useEffect(() => {
    let active = true;
    void refreshSession().catch(async (error: unknown) => {
      if (error instanceof AuthError && error.status === 401) {
        await clearOfflineSessionHint();
      } else if (isOfflineOrNetworkError(error)) {
        const hint = await readOfflineSessionHint();
        if (active && hint) {
          setUser({
            id: hint.user.id,
            email: hint.user.email ?? undefined,
            aud: "authenticated",
            role: "authenticated",
            app_metadata: {},
            user_metadata: {},
            created_at: hint.updated_at,
          } as User);
          setProfile(hint.profile);
          setOfflineHydrated(true);
          setError(null);
          setLoading(false);
          return;
        }
        if (active) setError("We couldn’t reconnect. Check your connection and try again.");
      } else if (active) {
        setError("We couldn’t reconnect. Check your connection and try again.");
      }
      if (active) setLoading(false);
    });
    const expired = () => {
      setExpired(true);
      setRevoked(false);
      setOfflineHydrated(false);
      void clearOfflineSessionHint();
      queryClient.clear();
    };
    const revoked = () => {
      const revokedUserId = getSessionSnapshot()?.user.id;
      setRevoked(true);
      setOfflineHydrated(false);
      // Complete the local sign-out: drop the access token and every local
      // copy of the session so a still-valid JWT cannot keep using this device.
      setAccessToken(null);
      void (async () => {
        await queryClient.cancelQueries().catch(() => undefined);
        if (revokedUserId) {
          try {
            await clearDevicePushSubscription(revokedUserId);
          } catch {
            /* Best-effort push cleanup; the server revoked the session. */
          }
          try {
            await unsubscribeFromPush();
          } catch {
            /* Optional browser PushManager cleanup. */
          }
          await clearAllUserData(revokedUserId).catch(() => undefined);
          clearUserOutbox(revokedUserId);
        }
        await clearOfflineSessionHint().catch(() => undefined);
        queryClient.clear();
        await supabase.removeAllChannels();
      })();
    };
    window.addEventListener(SESSION_EXPIRED, expired);
    window.addEventListener(SESSION_REVOKED, revoked);
    return () => {
      active = false;
      window.removeEventListener(SESSION_EXPIRED, expired);
      window.removeEventListener(SESSION_REVOKED, revoked);
    };
  }, [queryClient]);
  useEffect(() => {
    if (!user && !offlineHydrated) return;
    const reconnect = () => {
      if (offlineHydrated) {
        void refreshSession()
          .then(() => {
            void queryClient.invalidateQueries();
          })
          .catch(async (error: unknown) => {
            if (error instanceof AuthError && error.status === 401) {
              setOfflineHydrated(false);
              setUser(null);
              setProfile(null);
              await clearOfflineSessionHint();
            }
          });
      } else {
        void queryClient.invalidateQueries();
      }
    };
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [user, offlineHydrated, queryClient]);
  useEffect(() => {
    const version = ++sequence.current;
    if (!session) {
      if (!offlineHydrated) {
        setUser(null);
        setProfile(null);
      }
      return;
    }
    setOfflineHydrated(false);
    setError(null);
    void (async () => {
      try {
        const result = await supabase.auth.getUser(session.accessToken);
        if (result.error || !result.data.user) throw new Error("user_unavailable");
        let nextProfile: Profile | null = null;
        if (!session.mfaRequired) {
          const result = await supabase
            .from("profiles")
            .select("*")
            .eq("id", session.user.id)
            .single();
          if (result.error) throw new Error("profile_unavailable");
          nextProfile = result.data;
        }
        if (version !== sequence.current) return;
        setUser(result.data.user);
        setProfile(nextProfile);
        setExpired(false);
        setRevoked(false);
        supabase.realtime.setAuth(session.accessToken);
        if (!session.mfaRequired && nextProfile) {
          void writeOfflineSessionHint(
            { id: result.data.user.id, email: result.data.user.email ?? null },
            nextProfile,
          );
        }
      } catch {
        if (version === sequence.current) setError("We couldn’t load your account. Try again.");
      } finally {
        if (version === sequence.current) setLoading(false);
      }
    })();
  }, [session, offlineHydrated]);
  useEffect(() => {
    const isMfaRequired = Boolean(session?.mfaRequired);
    if (session && (!hadSession.current || (wasMfaRequired.current && !isMfaRequired))) {
      publishSignedIn();
    }
    hadSession.current = Boolean(session);
    wasMfaRequired.current = isMfaRequired;
  }, [session]);
  useEffect(() => {
    if (!session) return;
    const delay = Math.max(
      1_000,
      Math.min(50 * 60_000, session.expiresAt * 1000 - Date.now() - 60_000),
    );
    const timer = window.setTimeout(() => {
      void refreshSession().catch(() => undefined);
    }, delay);
    const resume = () => {
      if (document.visibilityState === "visible" && session.expiresAt * 1000 < Date.now() + 60_000)
        void refreshSession().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [session]);
  useEffect(() => {
    if (isLoading) return;
    let active = true;
    let inFlight = false;
    let lastAttemptAt = 0;
    const revalidate = (force: boolean, requireVisible: boolean) => {
      if (!active || inFlight) return;
      if (requireVisible && document.visibilityState !== "visible") return;
      if (navigator.onLine === false) return;
      const current = getSessionSnapshot();
      // A pending MFA session must re-check: the browser tab may have completed
      // TOTP and upgraded the shared cookie to AAL2 while this window waited.
      if (current ? !current.mfaRequired : Boolean(getAccessToken())) return;
      const now = Date.now();
      if (!force && now - lastAttemptAt < AUTH_RECHECK_THROTTLE_MS) return;
      lastAttemptAt = now;
      inFlight = true;
      // A failed recheck is silent: the auth error surface still owns recovery.
      void refreshSession()
        .catch(() => undefined)
        .finally(() => {
          inFlight = false;
        });
    };
    const onFocus = () => revalidate(false, true);
    const onVisibility = () => revalidate(false, true);
    const onPageShow = () => revalidate(false, true);
    const onOnline = () => revalidate(false, true);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onOnline);
    const unsubscribe = subscribeToSignedIn(() => revalidate(true, false));
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onOnline);
      unsubscribe();
    };
  }, [isLoading]);
  const signOut = async (all = false) => {
    const signingOutUserId = user?.id;
    await settleBeforeSignOut();
    await queryClient.cancelQueries();
    if (signingOutUserId) {
      try {
        await clearDevicePushSubscription(signingOutUserId);
      } catch {
        /* Best-effort push cleanup before token revocation; never block offline logout. */
      }
      try {
        await unsubscribeFromPush();
      } catch {
        /* Optional browser PushManager cleanup. */
      }
      await clearAllUserData(signingOutUserId);
      clearUserOutbox(signingOutUserId);
    }
    setOfflineHydrated(false);
    try {
      await logoutSession(all);
    } finally {
      if (signingOutUserId) {
        await clearAllUserData(signingOutUserId);
        clearUserOutbox(signingOutUserId);
      }
      await clearOfflineSessionHint();
      setUser(null);
      setProfile(null);
      setExpired(false);
      setRevoked(false);
      queryClient.clear();
      await supabase.removeAllChannels();
    }
  };
  const id = user?.id;
  const mfaRequired = session?.mfaRequired ?? false;
  // biome-ignore lint/correctness/useExhaustiveDependencies: signOut is recreated each render; depending on it would restart the 90s heartbeat instead of keeping its cadence.
  useEffect(() => {
    if (!id || mfaRequired) return;
    const fingerprint = getOrCreateDeviceFingerprint() ?? "";
    let kicked = false;
    const update = async () => {
      if (document.visibilityState !== "visible" || !getAccessToken()) return;
      const now = new Date().toISOString();
      const [profileResult, deviceResult] = await Promise.all([
        supabase.from("profiles").update({ last_seen_at: now }).eq("id", id),
        supabase
          .from("devices")
          .update({ last_active_at: now })
          .eq("user_id", id)
          .eq("device_fingerprint", fingerprint)
          .is("revoked_at", null)
          .select("id"),
      ]);
      if (profileResult.error || deviceResult.error) {
        console.error("Presence update failed");
        return;
      }
      // No live row is normal before the first registration or for legacy rows.
      // Only an explicit tombstone proves the session was revoked elsewhere.
      if (deviceResult.data?.length || kicked) return;
      const confirm = await supabase
        .from("devices")
        .select("id, revoked_at")
        .eq("user_id", id)
        .eq("device_fingerprint", fingerprint)
        .limit(1);
      if (confirm.error) {
        console.error("Presence check failed");
        return;
      }
      if (shouldKickDevice(deviceResult.data, confirm.data?.[0])) {
        kicked = true;
        void signOut(false).catch(() => undefined);
      }
    };
    void update();
    const timer = window.setInterval(() => {
      void update();
    }, 90_000);
    return () => clearInterval(timer);
  }, [id, mfaRequired]);
  const completeMfa = async (code: string) => {
    if (!session?.factorId) throw new Error("Missing factor");
    const result = await refreshSession({ totp_code: code, factor_id: session.factorId });
    if (result.aal !== "aal2") throw new Error("MFA upgrade failed");
  };
  const completeMfaWithBackupCode = async (code: string) => {
    const result = await authApi<{ success: boolean }>("backup-code-verify", {
      code,
      mfaChallengeId: session?.mfaChallengeId,
    });
    if (!result.success) throw new Error("Invalid backup code");
    await refreshSession();
  };
  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isLoading,
        error,
        mfaRequired,
        mfaChallengeId: session?.mfaChallengeId ?? null,
        factorId: session?.factorId ?? null,
        sessionExpired,
        sessionRevoked,
        refreshUser,
        signOut,
        completeMfa,
        completeMfaWithBackupCode,
        signIn: async (email, mode, redirect, turnstileToken) => {
          await authApi("signin", {
            email,
            mode,
            redirect,
            turnstileToken,
            language: readStoredLanguage() ?? detectDeviceLanguage(),
            device_fingerprint: getOrCreateDeviceFingerprint(),
            device_name: getDeviceName(),
          });
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
