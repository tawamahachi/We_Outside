import { View, Text, Platform, KeyboardAvoidingView, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { BrandMark } from "@/components/ui";
import { AuthForm } from "@/components/AuthForm";
import { serif, sans } from "@/lib/design";

/**
 * Full-screen host for <AuthForm />. Also serves `/(auth)/verify?email=` — the
 * form owns both OTP steps, so the code entry no longer needs its own route.
 */
export default function SignInScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingHorizontal: 28,
            paddingVertical: 40,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <AuthForm
            initialEmail={params.email ? String(params.email) : undefined}
            header={
              <View style={{ alignItems: "center", marginBottom: 36 }}>
                <BrandMark size={52} style={{ marginBottom: 16 }} />
                <Text
                  style={{
                    fontFamily: serif,
                    fontSize: 38,
                    fontWeight: "600",
                    color: colors.textPrimary,
                    letterSpacing: -1,
                  }}
                >
                  We Outside
                </Text>
                <Text
                  style={{
                    fontFamily: sans,
                    fontSize: 14,
                    color: colors.textSecondary,
                    marginTop: 6,
                    textAlign: "center",
                  }}
                >
                  Sign in to plan your city.
                </Text>
              </View>
            }
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
