import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Platform, View } from "react-native";
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AnalyticsRouteTracker } from "@/components/AnalyticsRouteTracker";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { SubscriptionProvider } from "@/context/SubscriptionContext";
import { useSubscription } from "@/context/SubscriptionContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { isPublicRoute } from "@/lib/auth-validation";
import { ONBOARDING_KEY } from "@/app/onboarding";
import "../global.css";

function SubscriptionUpgradeBridge() {
  const router = useRouter();
  const { setUpgradeHandler } = useSubscription();

  useEffect(() => {
    setUpgradeHandler(() => {
      router.push("/settings/upgrade" as never);
    });

    return () => {
      setUpgradeHandler(() => {});
    };
  }, [router, setUpgradeHandler]);

  return null;
}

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

  // Admin portal (web): route straight to the self-gated admin panel.
  useEffect(() => {
    if (isAdminPortal) router.replace('/admin' as any);
  }, [isAdminPortal, router]);

  // ── Mandatory auth gate ──────────────────────────────────────────────────
  // Wait until both auth and the onboarding flag have resolved, then route:
  //   no session  → /(auth)/sign-in (unless already there or on a public route)
  //   session     → leave the auth group for onboarding (first run) or the app
  useEffect(() => {
    if (isAdminPortal) return;
    if (authLoading || onboardingDone === null) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!session) {
      if (!inAuthGroup && !isPublicRoute(segments as string[])) {
        router.replace('/(auth)/sign-in' as any);
      }
      return;
    }

    if (inAuthGroup) {
      router.replace((onboardingDone ? '/(tabs)' : '/onboarding') as any);
    }
  }, [isAdminPortal, authLoading, onboardingDone, session, segments, router]);

  // Keep the Stack mounted at all times so router.replace always has a
  // navigator; cover the pre-resolution frame with a splash overlay so no
  // protected screen flashes before the gate redirects.
  const showSplash = !isAdminPortal && (authLoading || onboardingDone === null);

  return (
    <>
      <AnalyticsRouteTracker />
      <SubscriptionUpgradeBridge />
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
          <SubscriptionProvider>
            <View style={{ flex: 1, backgroundColor: "#F4F1EA" }}>
              <StatusBar style="dark" />
              <RootNavigator />
            </View>
          </SubscriptionProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
