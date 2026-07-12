import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Award, Check } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import {
  getPartnerLoyaltyWaitlistEnabled,
  setPartnerLoyaltyWaitlistEnabled,
} from "@/lib/user-settings";
import { SoftCard } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

export default function LoyaltySettingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    getPartnerLoyaltyWaitlistEnabled().then(setJoined);
  }, []);

  async function handleToggle() {
    tapHaptic().catch(() => {});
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
      contentContainerStyle={{ padding: 20, paddingTop: 60, paddingBottom: 48 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 24 }}>
        <Pressable
          onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
          style={{
            width: 36,
            height: 36,
            borderRadius: RADIUS.soft,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surface,
            ...SOFT_SHADOW_SM,
          }}
        >
          <ArrowLeft size={16} color={colors.textPrimary} />
        </Pressable>
        <Text style={{ fontFamily: serif, fontSize: 26, fontWeight: "600", color: colors.textPrimary }}>
          Partner loyalty
        </Text>
      </View>

      <SoftCard contentStyle={{ padding: 20 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: RADIUS.soft,
            backgroundColor: `${colors.accent}14`,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 14,
          }}
        >
          <Award size={20} color={colors.accent} />
        </View>
        <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary, marginBottom: 8 }}>
          Early access rollout
        </Text>
        <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginBottom: 18 }}>
          Join the rollout list for linked restaurant loyalty wallets, partner
          rewards, and redemption inside saved plans when the integration goes
          live.
        </Text>
        <Pressable
          onPress={handleToggle}
          style={({ pressed }) => ({
            borderRadius: RADIUS.xl,
            paddingVertical: 13,
            alignItems: "center",
            flexDirection: "row",
            justifyContent: "center",
            gap: 8,
            backgroundColor: joined ? `${colors.accent}14` : colors.accent,
            borderWidth: joined ? 1 : 0,
            borderColor: joined ? colors.accent : "transparent",
            opacity: pressed ? 0.8 : 1,
            ...(joined
              ? {}
              : { ...SOFT_SHADOW_SM, shadowColor: colors.accent, shadowOpacity: 0.35 }),
          })}
        >
          {joined && <Check size={15} color={colors.accent} />}
          <Text
            style={{
              fontFamily: sans,
              fontSize: 14,
              fontWeight: "700",
              color: joined ? colors.accent : "#FFFFFF",
            }}
          >
            {joined ? "On the waitlist" : "Join the waitlist"}
          </Text>
        </Pressable>
        {joined && (
          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, textAlign: "center", marginTop: 12 }}>
            Tap again to leave the list.
          </Text>
        )}
      </SoftCard>
    </ScrollView>
  );
}
