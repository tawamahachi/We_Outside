/**
 * The sign-in form — email OTP (both steps) + Google, with no navigation of its
 * own. Hosted by `app/(auth)/sign-in.tsx` full-screen and by `<SignInPrompt />`
 * inside a centred modal, so a guest can sign in without leaving the page they
 * were on. One copy: the modal used to carry its own CTA and drifted a whole
 * design system behind the screen.
 */

import { useEffect, useState, type ReactNode } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator } from "react-native";
import { Link } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { PressableScale } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import {
  isCompleteOtp,
  isValidEmail,
  normalizeEmail,
  normalizeOtp,
} from "@/lib/auth-validation";

const DANGER = "#C0392B";
const RESEND_COOLDOWN = 60;

interface AuthFormProps {
  /** Shown above the email step. The code step renders its own heading. */
  header?: ReactNode;
  /** Seed + jump straight to the code step (deep-linked `?email=`). */
  initialEmail?: string;
  /**
   * Fired once the OTP verifies. Screens can ignore it (the root gate routes on
   * the session change); the modal uses it to close and reveal the page.
   */
  onSignedIn?: () => void;
}

export function AuthForm({ header, initialEmail, onSignedIn }: AuthFormProps) {
  const { colors } = useTheme();
  const { signInWithEmailOtp, signInWithGoogle, verifyEmailOtp } = useAuth();

  const seed = (initialEmail ?? "").trim();
  const [step, setStep] = useState<"email" | "code">(seed ? "code" : "email");
  const [email, setEmail] = useState(seed);
  const [code, setCode] = useState("");
  const [emailPending, setEmailPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [resendIn, setResendIn] = useState(RESEND_COOLDOWN);
  const [error, setError] = useState<string | null>(null);

  const busy = emailPending || googlePending;

  // Cooldown only runs while the code step is up.
  useEffect(() => {
    if (step !== "code" || resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, resendIn]);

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
    setEmail(normalized);
    setCode("");
    setResent(false);
    setResendIn(RESEND_COOLDOWN);
    setStep("code");
  }

  async function handleGoogle() {
    if (busy) return;
    setError(null);
    setGooglePending(true);
    const result = await signInWithGoogle();
    setGooglePending(false);
    // Success resolves through onAuthStateChange. Ignore explicit cancels.
    if (!result.ok && result.code !== "cancelled") {
      setError(result.message);
    }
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
    onSignedIn?.();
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

  const errorBanner = error ? (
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
  ) : null;

  if (step === "code") {
    return (
      <View>
        <Text
          style={{
            fontFamily: serif,
            fontSize: 26,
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
            marginBottom: 24,
          }}
        >
          We sent a 6-digit code to{" "}
          <Text style={{ fontWeight: "700", color: colors.textPrimary }}>{email}</Text>.
        </Text>

        {errorBanner}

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
          autoFocus
          editable={!verifying}
          onSubmitEditing={handleVerify}
          style={{
            fontFamily: serif,
            fontSize: 32,
            fontWeight: "600",
            letterSpacing: 12,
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
        <View style={{ alignItems: "center", marginTop: 20 }}>
          {resent && (
            <Text
              style={{ fontFamily: sans, fontSize: 13, color: colors.primary, marginBottom: 6 }}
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

        <Pressable
          onPress={() => {
            setStep("email");
            setError(null);
          }}
          hitSlop={8}
          style={{ alignItems: "center", marginTop: 16 }}
        >
          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary }}>
            ← Use a different email
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      {header}

      {errorBanner}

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
        <Text style={{ fontFamily: sans, fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>
          {emailPending ? "Sending code…" : "Continue with email"}
        </Text>
      </PressableScale>

      {/* Divider */}
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 20 }}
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
          <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "700", color: colors.accent }}>
            G
          </Text>
        )}
        <Text style={{ fontFamily: sans, fontSize: 15, fontWeight: "600", color: colors.textPrimary }}>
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
          marginTop: 22,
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
    </View>
  );
}
