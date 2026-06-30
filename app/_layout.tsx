import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform, View } from "react-native";
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AnalyticsRouteTracker } from "@/components/AnalyticsRouteTracker";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { SubscriptionProvider } from "@/context/SubscriptionContext";
import { useSubscription } from "@/context/SubscriptionContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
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

  useEffect(() => {
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.location.hostname === 'portal.weoutside.co.zw'
    ) {
      router.replace('/admin' as any);
    }
  }, []);

  useEffect(() => {
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.location.hostname === 'portal.weoutside.co.zw'
    ) return;

    AsyncStorage.getItem(ONBOARDING_KEY).then((done) => {
      if (!done) router.replace("/landing" as any);
    });
  }, []);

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
