import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Platform, Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
import type { Session, User } from "@supabase/supabase-js";
import {
  identifyAnalyticsUser,
  resetAnalyticsUser,
  trackEvent,
} from "@/lib/analytics";
import { syncLocalSavedToRemote } from "@/lib/favourites";
import { syncUserProfile } from "@/lib/gamification";
import { supabase } from "@/lib/supabase";
import {
  authFailure,
  isSamePasswordError,
  mapAuthError,
  type AuthResult,
} from "@/lib/auth-validation";

WebBrowser.maybeCompleteAuthSession();

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  authLoading: boolean;
  /** Google OAuth (PKCE). Resolves a typed result; web navigates away mid-call. */
  signInWithGoogle: () => Promise<AuthResult>;
  /** Send a 6-digit email OTP, creating the user if new. */
  signInWithEmailOtp: (email: string) => Promise<AuthResult>;
  /** Verify the 6-digit code; success establishes the session via onAuthStateChange. */
  verifyEmailOtp: (email: string, token: string) => Promise<AuthResult>;
  /** Admin portal only: email-or-username + password. No self-registration. */
  signInWithAdminPassword: (identifier: string, password: string) => Promise<AuthResult>;
  /** Sets a password on the current session (invited-admin setup flow). */
  setNewPassword: (password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  authLoading: true,
  signInWithGoogle: async () => ({ ok: true }),
  signInWithEmailOtp: async () => ({ ok: true }),
  verifyEmailOtp: async () => ({ ok: true }),
  signInWithAdminPassword: async () => ({ ok: true }),
  setNewPassword: async () => ({ ok: true }),
  signOut: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    // Load persisted session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        identifyAnalyticsUser(session.user.id, {
          email: session.user.email ?? null,
        }).catch(() => {});
        syncUserProfile(session.user).catch(() => {});
        syncLocalSavedToRemote().catch(() => {});
      } else {
        resetAnalyticsUser().catch(() => {});
      }
      setAuthLoading(false);
    });

    // Keep session in sync across the lifetime of the app
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user) {
        identifyAnalyticsUser(session.user.id, {
          email: session.user.email ?? null,
        }).catch(() => {});
        syncUserProfile(session.user).catch(() => {});
        syncLocalSavedToRemote().catch(() => {});
      } else {
        resetAnalyticsUser().catch(() => {});
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Handle the OAuth redirect deep link when the app is already open
  useEffect(() => {
    if (Platform.OS === "web") return;

    const handleUrl = async (event: { url: string }) => {
      if (!event.url.startsWith("harare-vibe://auth/callback")) return;
      try {
        const url = new URL(event.url);
        const code = url.searchParams.get("code");
        if (code) {
          await supabase.auth.exchangeCodeForSession(event.url);
        }
        // Also handle implicit flow tokens in the fragment
        const params = new URLSearchParams(url.hash.slice(1));
        const access_token = params.get("access_token");
        const refresh_token = params.get("refresh_token");
        if (access_token && refresh_token) {
          await supabase.auth.setSession({ access_token, refresh_token });
        }
      } catch (e) {
        console.warn("Auth callback error:", e);
      }
    };

    const sub = Linking.addEventListener("url", handleUrl);
    // Also check if the app was cold-started via the redirect URL
    Linking.getInitialURL().then((url) => {
      if (url) handleUrl({ url });
    });

    return () => sub.remove();
  }, []);

  // Note: sign-in methods do NOT toggle the global `authLoading` (that flag is
  // reserved for initial session resolution — flipping it mid-flow would unmount
  // the sign-in screen behind the root gate's splash). Screens own local pending
  // state; these methods return a typed AuthResult instead.
  async function signInWithGoogle(): Promise<AuthResult> {
    try {
      const redirectTo = AuthSession.makeRedirectUri({
        scheme: "harare-vibe",
        path: Platform.OS === "web" ? "" : "auth/callback",
      });

      if (Platform.OS === "web") {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          // Let Supabase perform the full-page redirect (avoids popup blockers).
          options: { redirectTo },
        });
        if (error) return mapAuthError(error);
        // Page is navigating away; the returning load establishes the session.
        return { ok: true };
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error || !data?.url) return mapAuthError(error);

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== "success" || !result.url) {
        return authFailure("cancelled");
      }

      const url = new URL(result.url);
      const code = url.searchParams.get("code");
      if (code) {
        const { error: exchangeError } =
          await supabase.auth.exchangeCodeForSession(result.url);
        if (exchangeError) return mapAuthError(exchangeError);
      } else {
        // Fallback for implicit-flow fragment tokens (kept for resilience).
        const params = new URLSearchParams(url.hash.slice(1));
        const access_token = params.get("access_token");
        const refresh_token = params.get("refresh_token");
        if (access_token && refresh_token) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token,
            refresh_token,
          });
          if (sessionError) return mapAuthError(sessionError);
        }
      }

      trackEvent("auth_sign_in", { method: "google" }).catch(() => {});
      return { ok: true };
    } catch (e) {
      return mapAuthError(e);
    }
  }

  async function signInWithEmailOtp(email: string): Promise<AuthResult> {
    try {
      // No emailRedirectTo → Supabase sends a 6-digit code (paired with the
      // {{ .Token }} email template) rather than a magic link.
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true },
      });
      if (error) return mapAuthError(error);
      return { ok: true };
    } catch (e) {
      return mapAuthError(e);
    }
  }

  async function verifyEmailOtp(
    email: string,
    token: string,
  ): Promise<AuthResult> {
    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: "email",
      });
      if (error) return mapAuthError(error);
      // Success → onAuthStateChange fires, setting the session + syncing profile.
      trackEvent("auth_sign_in", { method: "email_otp" }).catch(() => {});
      return { ok: true };
    } catch (e) {
      return mapAuthError(e);
    }
  }

  async function signInWithAdminPassword(
    identifier: string,
    password: string,
  ): Promise<AuthResult> {
    try {
      const { data: email, error: lookupError } = await supabase.rpc(
        "lookup_admin_email_by_identifier" as any,
        { p_identifier: identifier } as any,
      );
      if (lookupError || !email) return authFailure("invalid_credentials");

      const { error } = await supabase.auth.signInWithPassword({
        email: email as unknown as string,
        password,
      });
      if (error) return mapAuthError(error);

      trackEvent("auth_sign_in", { method: "admin_password" }).catch(() => {});
      return { ok: true };
    } catch (e) {
      return mapAuthError(e);
    }
  }

  async function setNewPassword(password: string): Promise<AuthResult> {
    try {
      const { error } = await supabase.auth.updateUser({ password });

      // `same_password` = they typed the password already on the account. This
      // flow is reached from an emailed invite/recovery link, so the session is
      // already proof of ownership and their password works as-is — finish setup
      // instead of dead-ending them into "pick a different one".
      if (error && !isSamePasswordError(error)) {
        // GoTrue's own code/message, kept out of the UI but visible in the
        // console — the generic "unknown" copy is otherwise undebuggable.
        console.warn("setNewPassword failed:", error.code ?? error.status, error.message);
        return mapAuthError(error);
      }

      // Best-effort: app/admin/_layout.tsx's mustSetPassword check (re-read from
      // app_admins on next load) is the durable fallback if this one call fails.
      const { error: markError } = await supabase.rpc(
        "mark_admin_password_set" as any,
      );
      if (markError) console.warn("mark_admin_password_set failed:", markError.message);

      return { ok: true };
    } catch (e) {
      return mapAuthError(e);
    }
  }

  async function signOut() {
    setAuthLoading(true);
    trackEvent("auth_sign_out").catch(() => {});
    await supabase.auth.signOut();
    setSession(null);
    resetAnalyticsUser().catch(() => {});
    setAuthLoading(false);
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        authLoading,
        signInWithGoogle,
        signInWithEmailOtp,
        verifyEmailOtp,
        signInWithAdminPassword,
        setNewPassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
