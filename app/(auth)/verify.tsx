import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
  Pressable,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BrandMark, PressableScale } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { isCompleteOtp, normalizeOtp } from "@/lib/auth-validation";

const DANGER = "#C0392B";
const RESEND_COOLDOWN = 60;

export default function VerifyScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { verifyEmailOtp, signInWithEmailOtp } = useAuth();
  const params = useLocalSearchParams<{ email?: string }>();
  const email = String(params.email ?? "");

  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [resendIn, setResendIn] = useState(RESEND_COOLDOWN);
  const [error, setError] = useState<string | null>(null);

  // Countdown for the resend cooldown.
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  // Direct deep-link with no email param → bounce back to sign-in.
  if (!email) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
          padding: 28,
        }}
      >
        <BrandMark size={44} style={{ marginBottom: 20 }} />
        <Text
          style={{
            fontFamily: sans,
            fontSize: 14,
            color: colors.textSecondary,
            textAlign: "center",
            marginBottom: 16,
          }}
        >
          We lost track of which email to verify.
        </Text>
        <PressableScale
          onPress={() => router.replace("/(auth)/sign-in" as any)}
          style={{
            borderRadius: RADIUS.xl,
            backgroundColor: colors.accent,
            paddingVertical: 14,
            paddingHorizontal: 24,
          }}
        >
          <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
            Back to sign in
          </Text>
        </PressableScale>
      </SafeAreaView>
    );
  }

  async function handleVerify() {
    if (verifying) return;
    setError(null);
    if (!isCompleteOtp(code)) {
      setError("Enter the 6-digit code.");
      return;
    }
    setVerifying(true);
    const result = await verifyEmailOtp(email, normalizeOtp(code));
    setVerifying(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    // Success: the root gate routes onward as the session updates.
  }

  async function handleResend() {
    if (resendIn > 0 || resending) return;
    setError(null);
    setResent(false);
    setResending(true);
    const result = await signInWithEmailOtp(email);
    setResending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setResent(true);
    setResendIn(RESEND_COOLDOWN);
  }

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
          <BrandMark size={44} style={{ marginBottom: 20, alignSelf: "center" }} />
          <Text
            style={{
              fontFamily: serif,
              fontSize: 30,
              fontWeight: "600",
              color: colors.textPrimary,
              letterSpacing: -0.6,
              marginBottom: 8,
            }}
          >
            Check your email
          </Text>
          <Text
            style={{
              fontFamily: sans,
              fontSize: 14,
              color: colors.textSecondary,
              lineHeight: 20,
              marginBottom: 28,
            }}
          >
            We sent a 6-digit code to{" "}
            <Text style={{ fontWeight: "700", color: colors.textPrimary }}>{email}</Text>.
          </Text>

          {error && (
            <View
              style={{
                backgroundColor: "rgba(192, 57, 43, 0.10)",
                borderRadius: RADIUS.soft,
                paddingVertical: 12,
                paddingHorizontal: 16,
                marginBottom: 16,
              }}
            >
              <Text style={{ fontFamily: sans, fontSize: 13, color: DANGER }}>{error}</Text>
            </View>
          )}

          <TextInput
            value={code}
            onChangeText={(t) => {
              setCode(normalizeOtp(t));
              if (error) setError(null);
            }}
            placeholder="••••••"
            placeholderTextColor={colors.textSecondary}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            editable={!verifying}
            onSubmitEditing={handleVerify}
            style={{
              fontFamily: serif,
              fontSize: 34,
              fontWeight: "600",
              letterSpacing: 14,
              textAlign: "center",
              color: colors.textPrimary,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.soft,
              paddingVertical: 18,
              paddingHorizontal: 16,
              ...SOFT_SHADOW_SM,
            }}
          />

          <PressableScale
            onPress={handleVerify}
            disabled={verifying}
            style={{
              marginTop: 16,
              borderRadius: RADIUS.xl,
              backgroundColor: colors.accent,
              paddingVertical: 17,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 8,
              opacity: verifying ? 0.7 : 1,
              ...SOFT_SHADOW_SM,
              shadowColor: colors.accent,
              shadowOpacity: 0.4,
            }}
          >
            {verifying && <ActivityIndicator size="small" color="#FFFFFF" />}
            <Text style={{ fontFamily: sans, fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>
              {verifying ? "Verifying…" : "Verify & continue"}
            </Text>
          </PressableScale>

          {/* Resend */}
          <View style={{ alignItems: "center", marginTop: 24 }}>
            {resent && (
              <Text
                style={{
                  fontFamily: sans,
                  fontSize: 13,
                  color: colors.primary,
                  marginBottom: 6,
                }}
              >
                New code sent.
              </Text>
            )}
            <Pressable onPress={handleResend} disabled={resendIn > 0 || resending} hitSlop={8}>
              <Text
                style={{
                  fontFamily: sans,
                  fontSize: 14,
                  color: resendIn > 0 ? colors.textSecondary : colors.accent,
                  fontWeight: "600",
                }}
              >
                {resending
                  ? "Sending…"
                  : resendIn > 0
                    ? `Resend code in ${resendIn}s`
                    : "Resend code"}
              </Text>
            </Pressable>
          </View>

          {/* Change email */}
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            style={{ alignItems: "center", marginTop: 18 }}
          >
            <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary }}>
              ← Use a different email
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
