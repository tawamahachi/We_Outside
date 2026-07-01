import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { isValidNewPassword } from "@/lib/auth-validation";
import { KeyRound, Shield } from "lucide-react-native";

export default function SetAdminPasswordScreen() {
  const { colors } = useTheme();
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
        <ActivityIndicator size="large" color={colors.accent} />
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
        <View
          style={{
            width: 64,
            height: 64,
            borderWidth: 1,
            borderColor: "#ef4444",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 18,
          }}
        >
          <Shield size={28} color="#ef4444" />
        </View>
        <Text
          style={{
            color: colors.textPrimary,
            fontSize: 24,
            fontWeight: "800",
            marginBottom: 8,
            textAlign: "center",
          }}
        >
          Link Invalid or Expired
        </Text>
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: 14,
            textAlign: "center",
            lineHeight: 22,
            marginBottom: 20,
            maxWidth: 420,
          }}
        >
          Ask the admin who invited you to resend the invite from the Team tab.
        </Text>
        <Pressable
          onPress={() => router.replace("/admin" as any)}
          style={{
            paddingHorizontal: 20,
            paddingVertical: 12,
            borderWidth: 1,
            borderColor: colors.textPrimary,
          }}
        >
          <Text
            style={{
              color: colors.textPrimary,
              fontSize: 13,
              fontWeight: "800",
              letterSpacing: 1,
            }}
          >
            BACK TO SIGN IN
          </Text>
        </Pressable>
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
      <View
        style={{
          width: 64,
          height: 64,
          borderWidth: 1,
          borderColor: colors.textPrimary,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 18,
        }}
      >
        <KeyRound size={28} color={colors.textPrimary} />
      </View>
      <Text
        style={{
          color: colors.textPrimary,
          fontSize: 24,
          fontWeight: "800",
          marginBottom: 8,
        }}
      >
        Set Your Admin Password
      </Text>
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: 14,
          textAlign: "center",
          lineHeight: 22,
          marginBottom: 20,
          maxWidth: 420,
        }}
      >
        Choose a password to finish activating your admin account.
      </Text>

      <View style={{ width: "100%", maxWidth: 320, gap: 10 }}>
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="New password"
          placeholderTextColor={colors.textSecondary}
          secureTextEntry
          editable={!submitting}
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            color: colors.textPrimary,
            paddingHorizontal: 14,
            paddingVertical: 12,
            fontSize: 14,
          }}
        />
        <TextInput
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Confirm password"
          placeholderTextColor={colors.textSecondary}
          secureTextEntry
          editable={!submitting}
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            color: colors.textPrimary,
            paddingHorizontal: 14,
            paddingVertical: 12,
            fontSize: 14,
          }}
        />

        {error && (
          <Text style={{ color: "#ef4444", fontSize: 13, textAlign: "center" }}>
            {error}
          </Text>
        )}

        <Pressable
          onPress={handleSubmit}
          disabled={submitting || !password || !confirmPassword}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            backgroundColor: colors.textPrimary,
            paddingHorizontal: 20,
            paddingVertical: 12,
            borderWidth: 1,
            borderColor: colors.textPrimary,
            opacity: submitting || !password || !confirmPassword ? 0.6 : 1,
            marginTop: 4,
          }}
        >
          {submitting ? (
            <ActivityIndicator size="small" color={colors.background} />
          ) : (
            <Text
              style={{
                color: colors.background,
                fontSize: 13,
                fontWeight: "800",
                letterSpacing: 1,
              }}
            >
              SET PASSWORD
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}
