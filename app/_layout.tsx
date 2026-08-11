import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Platform, View } from "react-native";
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AnalyticsRouteTracker } from "@/components/AnalyticsRouteTracker";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { CreditsProvider } from "@/context/CreditsContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { isPublicRoute } from "@/lib/auth-validation";
import { ONBOARDING_KEY } from "@/app/onboarding";
import "../global.css";

function RootNavigator() {
  const router = useRouter();
  const segments = useSegments();
  const { session, authLoading } = useAuth();
  const [onboardingDone, setOnboardingDone] = useState<boolean | null>(null);

  const isAdminPortal =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location.hostname === 'portal.weoutside.co.zw';

  // Load the onboarding flag once.
  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_KEY).then((done) =>
      setOnboardingDone(!!done),
    );
  }, []);

  // Admin portal (web): route straight to the self-gated admin panel, which
  // owns its own (email-OTP) sign-in card.
  useEffect(() => {
    if (!isAdminPortal) return;
    const first = (segments as string[])[0];
    // Pass-throughs. Without these, every one of these URLs is yanked to /admin
    // and the visitor lands on the admin OTP card instead of the page they were
    // sent:
    //   'venue'   — the portal host serves the venue-owner portal too. Non-admins
    //               who land on /admin are forwarded to /venue by admin/_layout,
    //               which has already resolved the role.
    //   'partner' — the public onboarding form. Its whole point is that a
    //               restaurant with no account can open it from a link, so a
    //               redirect to a sign-in card defeats the feature.
    if (first === 'admin' || first === 'venue' || first === 'partner') return;
    router.replace('/admin' as any);
  }, [isAdminPortal, segments, router]);

  // ── Route gate ───────────────────────────────────────────────────────────
  // Wait until both auth and the onboarding flag have resolved, then route:
  //   guest on a protected route (restaurant/*, food-category, settings…)
  //               → /(auth)/sign-in; tabs + onboarding are public (guest
  //                 browsing — screens gate their own premium actions)
  //   session in the auth group → onboarding (first run) or the app
  //   first run at the tabs/root → /onboarding (guests and signed-in alike)
  useEffect(() => {
    if (isAdminPortal) return;
    if (authLoading || onboardingDone === null) return;

    const inAuthGroup = segments[0] === '(auth)';
    const onTabsOrRoot =
      (segments as string[]).length === 0 || segments[0] === '(tabs)';

    // Re-read storage at decision time: onboarding.finish() writes the flag
    // then replaces to "/" before this component's one-shot copy updates —
    // trusting the stale copy would bounce the user straight back.
    const sendFirstRunToOnboarding = () => {
      AsyncStorage.getItem(ONBOARDING_KEY).then((done) => {
        if (done) setOnboardingDone(true);
        else router.replace('/onboarding' as any);
      });
    };

    if (!session) {
      if (!inAuthGroup && !isPublicRoute(segments as string[])) {
        router.replace('/(auth)/sign-in' as any);
        return;
      }
      if (!onboardingDone && onTabsOrRoot) sendFirstRunToOnboarding();
      return;
    }

    if (inAuthGroup) {
      router.replace((onboardingDone ? '/(tabs)' : '/onboarding') as any);
      return;
    }
    if (!onboardingDone && onTabsOrRoot) sendFirstRunToOnboarding();
  }, [isAdminPortal, authLoading, onboardingDone, session, segments, router]);

  // Keep the Stack mounted at all times so router.replace always has a
  // navigator; cover the pre-resolution frame with a splash overlay so no
  // protected screen flashes before the gate redirects.
  const showSplash = !isAdminPortal && (authLoading || onboardingDone === null);

  return (
    <>
      <AnalyticsRouteTracker />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#F4F1EA" },
          animation: "slide_from_right",
        }}
      />
      {showSplash && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#F4F1EA",
          }}
        >
          <ActivityIndicator size="large" color="#C96E3F" />
        </View>
      )}
    </>
  );
}

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <CreditsProvider>
            <View style={{ flex: 1, backgroundColor: "#F4F1EA" }}>
              <StatusBar style="dark" />
              <RootNavigator />
            </View>
          </CreditsProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
