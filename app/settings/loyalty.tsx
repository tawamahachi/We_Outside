import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, CreditCard, Shield } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import {
  getPartnerLoyaltyWaitlistEnabled,
  setPartnerLoyaltyWaitlistEnabled,
} from "@/lib/user-settings";

const mono = {
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
} as const;

export default function LoyaltySettingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    getPartnerLoyaltyWaitlistEnabled().then(setJoined);
  }, []);

  async function handleToggle() {
    const next = !joined;
    setJoined(next);
    try {
      await setPartnerLoyaltyWaitlistEnabled(next);
    } catch {
      setJoined(!next);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          marginTop: 36,
          marginBottom: 20,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          style={{
            width: 40,
            height: 40,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: colors.textPrimary,
          }}
        >
          <ArrowLeft size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: mono.default,
              fontSize: 10,
              color: colors.accent,
              letterSpacing: 2,
            }}
          >
            // integrations
          </Text>
          <Text
            style={{
              fontFamily: mono.default,
              fontSize: 22,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            Partner Loyalty
          </Text>
        </View>
      </View>

      <View
        style={{
          borderWidth: 1.5,
          borderColor: colors.textPrimary,
          borderRadius: 8,
          backgroundColor: colors.surface,
          padding: 18,
          marginBottom: 16,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Shield size={16} color={colors.accent} />
          <Text
            style={{
              fontFamily: mono.default,
              fontSize: 13,
              fontWeight: "700",
              color: colors.textPrimary,
              textTransform: "uppercase",
            }}
          >
            Early Access Rollout
          </Text>
        </View>
        <Text
          style={{
            fontFamily: mono.default,
            fontSize: 11,
            color: colors.textSecondary,
            lineHeight: 18,
          }}
        >
          Join the rollout list for linked restaurant loyalty wallets, partner
          rewards, and redemption inside saved plans when the integration goes
          live.
        </Text>
        <Pressable
          onPress={handleToggle}
          style={{
            marginTop: 4,
            borderWidth: 1.5,
            borderColor: colors.textPrimary,
            borderRadius: 6,
            backgroundColor: joined ? colors.textPrimary : colors.background,
            paddingVertical: 14,
            alignItems: "center",
            flexDirection: "row",
            justifyContent: "center",
            gap: 8,
            shadowColor: colors.accent,
            shadowOffset: { width: 4, height: 4 },
            shadowOpacity: joined ? 1 : 0,
            shadowRadius: 0,
            elevation: joined ? 5 : 0,
          }}
        >
          <CreditCard size={14} color={joined ? colors.background : colors.textPrimary} />
          <Text
            style={{
              fontFamily: mono.default,
              fontSize: 11,
              fontWeight: "900",
              color: joined ? colors.background : colors.textPrimary,
              letterSpacing: 2,
            }}
          >
            {joined ? "ON THE WAITLIST" : "JOIN WAITLIST"}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
