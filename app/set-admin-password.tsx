import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { isValidNewPassword } from "@/lib/auth-validation";
import { serif, sans } from "@/lib/design";
import { AdminCard, Btn, Field, PortalWordmark, useAdminTheme } from "@/components/admin/ui";
import { KeyRound, Shield } from "lucide-react-native";

export default function SetAdminPasswordScreen() {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  const router = useRouter();
  const { user, authLoading, setNewPassword } = useAuth();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);

    if (!isValidNewPassword(password)) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setSubmitting(true);
    const result = await setNewPassword(password);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    router.replace("/admin" as any);
  }

  if (authLoading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="large" color={admin.green} />
      </View>
    );
  }

  if (!user) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <View style={{ width: "100%", maxWidth: 420 }}>
        <PortalWordmark />
        <AdminCard style={{ marginTop: 28, padding: 24, alignItems: "center" }} stripe={admin.danger}>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: admin.danger + "16",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 14,
            }}
          >
            <Shield size={24} color={admin.danger} />
          </View>
          <Text
            style={{
              fontFamily: serif,
              color: colors.textPrimary,
              fontSize: 21,
              fontWeight: "700",
              marginBottom: 8,
              textAlign: "center",
            }}
          >
            Link invalid or expired
          </Text>
          <Text
            style={{
              fontFamily: sans,
              color: colors.textSecondary,
              fontSize: 13,
              textAlign: "center",
              lineHeight: 20,
              marginBottom: 20,
            }}
          >
            Ask the admin who invited you to resend the invite from the Team tab.
          </Text>
          <Btn label="Back to sign in" kind="ghost" onPress={() => router.replace("/admin" as any)} />
        </AdminCard>
        </View>
      </View>
    );
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <View style={{ width: "100%", maxWidth: 400 }}>
        <PortalWordmark />
        <View style={{ alignItems: "center", marginTop: 28, marginBottom: 24 }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 18,
              backgroundColor: admin.green,
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 14,
            }}
          >
            <KeyRound size={26} color="#F4F1EA" />
          </View>
          <Text
            style={{
              fontFamily: serif,
              color: colors.textPrimary,
              fontSize: 26,
              fontWeight: "700",
              letterSpacing: -0.4,
              textAlign: "center",
            }}
          >
            Set your admin password
          </Text>
          <Text
            style={{
              fontFamily: sans,
              color: colors.textSecondary,
              fontSize: 13,
              textAlign: "center",
              lineHeight: 20,
              marginTop: 6,
            }}
          >
            Choose a password to finish activating your admin account.
          </Text>
        </View>

        <AdminCard style={{ padding: 24 }}>
          <Field
            label="New password"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 8 characters"
            secureTextEntry
            editable={!submitting}
            containerStyle={{ marginBottom: 14 }}
          />
          <Field
            label="Confirm password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Repeat the password"
            secureTextEntry
            editable={!submitting}
            containerStyle={{ marginBottom: 16 }}
          />

          {error && (
            <View
              style={{
                backgroundColor: admin.danger + "16",
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 14,
              }}
            >
              <Text style={{ fontFamily: sans, color: admin.danger, fontSize: 13, fontWeight: "600", textAlign: "center" }}>
                {error}
              </Text>
            </View>
          )}

          <Btn
            label="Set password"
            onPress={handleSubmit}
            loading={submitting}
            disabled={!password || !confirmPassword}
          />
        </AdminCard>
      </View>
    </View>
  );
}
