import { Stack } from "expo-router";

/**
 * Auth group. The root gate (app/_layout.tsx) detects `segments[0] === '(auth)'`
 * to allow these screens through without a session.
 */
export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#F4F1EA" },
        animation: "slide_from_right",
      }}
    />
  );
}
