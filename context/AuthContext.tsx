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

WebBrowser.maybeCompleteAuthSession();

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  authLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  authLoading: true,
  signInWithGoogle: async () => {},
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

  async function signInWithGoogle() {
    setAuthLoading(true);
    try {
      const redirectTo = AuthSession.makeRedirectUri({
        scheme: "harare-vibe",
        path: Platform.OS === "web" ? "" : "auth/callback",
      });

      if (Platform.OS === "web") {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo,
            // On web, let Supabase handle the redirect naturally to avoid popup blockers
          },
        });
        if (error) {
          console.warn("OAuth error:", error?.message);
          setAuthLoading(false);
        }
        return;
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });

      if (error || !data.url) {
        console.warn("OAuth error:", error?.message);
        setAuthLoading(false);
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

      if (result.type === "success" && result.url) {
        const url = new URL(result.url);
        const code = url.searchParams.get("code");
        if (code) {
          await supabase.auth.exchangeCodeForSession(result.url);
        } else {
          const params = new URLSearchParams(url.hash.slice(1));
          const access_token = params.get("access_token");
          const refresh_token = params.get("refresh_token");
          if (access_token && refresh_token) {
            await supabase.auth.setSession({ access_token, refresh_token });
          }
        }
      }
    } catch (e) {
      console.warn("signInWithGoogle error:", e);
    } finally {
      setAuthLoading(false);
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
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
