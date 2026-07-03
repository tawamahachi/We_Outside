import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, Link } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BrandMark, PressableScale } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { isValidEmail, normalizeEmail } from "@/lib/auth-validation";

const DANGER = "#C0392B";

export default function SignInScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { signInWithEmailOtp, signInWithGoogle } = useAuth();

  const [email, setEmail] = useState("");
  const [emailPending, setEmailPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busy = emailPending || googlePending;

  async function handleEmail() {
    if (busy) return;
    setError(null);
    const normalized = normalizeEmail(email);
    if (!isValidEmail(normalized)) {
      setError("Enter a valid email address.");
      return;
    }
    setEmailPending(true);
    const result = await signInWithEmailOtp(normalized);
    setEmailPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.push(`/(auth)/verify?email=${encodeURIComponent(normalized)}` as any);
  }

  async function handleGoogle() {
    if (busy) return;
    setError(null);
    setGooglePending(true);
    const result = await signInWithGoogle();
    setGooglePending(false);
    // Success routes via the root gate (onAuthStateChange). Ignore explicit cancels.
    if (!result.ok && result.code !== "cancelled") {
      setError(result.message);
    }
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
          {/* Brand */}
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

          {/* Error banner */}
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
              <Text style={{ fontFamily: sans, fontSize: 13, color: DANGER }}>
                {error}
              </Text>
            </View>
          )}

          {/* Email */}
          <Text
            style={{
              fontFamily: sans,
              fontSize: 12,
              fontWeight: "700",
              color: colors.textSecondary,
              letterSpacing: 0.5,
              textTransform: "uppercase",
              marginBottom: 8,
            }}
          >
            Email address
          </Text>
          <TextInput
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              if (error) setError(null);
            }}
            placeholder="you@example.com"
            placeholderTextColor={colors.textSecondary}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="go"
            editable={!busy}
            onSubmitEditing={handleEmail}
            style={{
              fontFamily: sans,
              fontSize: 16,
              color: colors.textPrimary,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.soft,
              paddingVertical: 15,
              paddingHorizontal: 16,
              ...SOFT_SHADOW_SM,
            }}
          />

          <PressableScale
            onPress={handleEmail}
            disabled={busy}
            style={{
              marginTop: 14,
              borderRadius: RADIUS.xl,
              backgroundColor: colors.accent,
              paddingVertical: 17,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 8,
              opacity: busy ? 0.7 : 1,
              ...SOFT_SHADOW_SM,
              shadowColor: colors.accent,
              shadowOpacity: 0.4,
            }}
          >
            {emailPending && <ActivityIndicator size="small" color="#FFFFFF" />}
            <Text
              style={{
                fontFamily: sans,
                fontSize: 15,
                fontWeight: "700",
                color: "#FFFFFF",
              }}
            >
              {emailPending ? "Sending code…" : "Continue with email"}
            </Text>
          </PressableScale>

          {/* Divider */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginVertical: 24,
            }}
          >
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
            <Text
              style={{
                fontFamily: sans,
                fontSize: 12,
                color: colors.textSecondary,
                textTransform: "uppercase",
                letterSpacing: 1,
              }}
            >
              or
            </Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          {/* Google */}
          <PressableScale
            onPress={handleGoogle}
            disabled={busy}
            style={{
              borderRadius: RADIUS.xl,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              paddingVertical: 16,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 10,
              opacity: busy ? 0.7 : 1,
              ...SOFT_SHADOW_SM,
            }}
          >
            {googlePending ? (
              <ActivityIndicator size="small" color={colors.textPrimary} />
            ) : (
              <Text
                style={{
                  fontFamily: serif,
                  fontSize: 18,
                  fontWeight: "700",
                  color: colors.accent,
                }}
              >
                G
              </Text>
            )}
            <Text
              style={{
                fontFamily: sans,
                fontSize: 15,
                fontWeight: "600",
                color: colors.textPrimary,
              }}
            >
              {googlePending ? "Connecting…" : "Continue with Google"}
            </Text>
          </PressableScale>

          {/* Legal */}
          <Text
            style={{
              fontFamily: sans,
              fontSize: 12,
              color: colors.textSecondary,
              textAlign: "center",
              lineHeight: 18,
              marginTop: 28,
            }}
          >
            By continuing you agree to our{"\n"}
            <Link href={"/legal/terms" as any} style={{ color: colors.accent }}>
              Terms
            </Link>{" "}
            and{" "}
            <Link href={"/legal/privacy" as any} style={{ color: colors.accent }}>
              Privacy Policy
            </Link>
            .
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
