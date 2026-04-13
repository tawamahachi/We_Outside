/**
 * Inline paywall modal that appears when a gated feature is accessed.
 * Shows what the user tried to do, which tier unlocks it, and quick CTAs.
 */

import {
  View,
  Text,
  Pressable,
  Modal,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { useState, useCallback, useEffect } from "react";
import {
  X,
  Zap,
  Lock,
  Sparkles,
  ArrowRight,
} from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { useSubscription } from "@/context/SubscriptionContext";
import {
  TIERS,
  CREDIT_PACKS,
  getMinimumTierForFeature,
  type FeatureKey,
} from "@/lib/subscription-tiers";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

const FEATURE_DESCRIPTIONS: Partial<Record<FeatureKey, string>> = {
  ai_date_plans:
    "You've used your 2 free AI plans this month. Upgrade for unlimited planning.",
  write_reviews:
    "Writing reviews is a Vibe Pass feature. Share your thoughts on every spot.",
  xp_badges:
    "XP earning and badge collection require Vibe Pass. Level up your profile.",
  unlimited_favourites:
    "Free accounts can save up to 5 spots. Upgrade for unlimited saves.",
  share_plans:
    "Sharing plans with friends requires Vibe Pass. Plan together.",
  live_pulse_full:
    "Full Live Pulse data shows real-time busyness across all venues.",
  offline_plan_fallback:
    "Offline plan mode keeps your night going when data runs out.",
  venue_verified_badge:
    "Get a verified badge on your venue listing. Build trust with every visitor.",
  venue_ai_recommends:
    "AI will actively recommend your venue to users planning nearby.",
};

interface PaywallModalProps {
  visible: boolean;
  feature?: FeatureKey;
  onDismiss: () => void;
}

export function PaywallModal({
  visible,
  feature,
  onDismiss,
}: PaywallModalProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const { subscription, remainingAIPlans } = useSubscription();

  const requiredTierKey = feature
    ? getMinimumTierForFeature(feature)
    : "vibe_pass";
  const requiredTier = TIERS[requiredTierKey];

  const desc = feature
    ? FEATURE_DESCRIPTIONS[feature] ??
      `This feature requires ${requiredTier.name}.`
    : "Upgrade to unlock this feature.";

  const handleUpgrade = () => {
    onDismiss();
    router.push("/settings/upgrade" as never);
  };

  const isAIGate = feature === "ai_date_plans";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <Pressable
        onPress={onDismiss}
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.6)",
          justifyContent: "flex-end",
        }}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            backgroundColor: colors.background,
            borderTopWidth: 2,
            borderColor: colors.textPrimary,
            paddingHorizontal: 20,
            paddingTop: 20,
            paddingBottom: 40,
          }}
        >
          {/* Close */}
          <Pressable
            onPress={onDismiss}
            style={{
              position: "absolute",
              top: 16,
              right: 16,
              width: 32,
              height: 32,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={16} color={colors.textPrimary} />
          </Pressable>

          {/* Lock icon */}
          <View
            style={{
              width: 48,
              height: 48,
              backgroundColor: colors.textPrimary,
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 16,
            }}
          >
            <Lock size={22} color={colors.background} />
          </View>

          {/* Title */}
          <Text
            style={{
              fontFamily: mono,
              fontSize: 16,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 2,
              marginBottom: 8,
            }}
          >
            {requiredTier.name} FEATURE
          </Text>

          {/* Description */}
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: colors.textSecondary,
              lineHeight: 18,
              marginBottom: 20,
            }}
          >
            {desc}
          </Text>

          {/* Pricing quick glance */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 20,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              padding: 12,
            }}
          >
            <Zap size={18} color="#8B5CF6" />
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 12,
                  fontWeight: "900",
                  color: colors.textPrimary,
                }}
              >
                {requiredTier.name} — $
                {requiredTier.pricing.annual_usd.toFixed(2)}/year
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: colors.textSecondary,
                  marginTop: 2,
                }}
              >
                One EcoCash payment • ~$
                {(requiredTier.pricing.annual_usd / 12).toFixed(2)}/mo
              </Text>
            </View>
          </View>

          {/* Upgrade CTA */}
          <Pressable
            onPress={handleUpgrade}
            style={{
              backgroundColor: "#8B5CF6",
              paddingVertical: 14,
              alignItems: "center",
              flexDirection: "row",
              justifyContent: "center",
              gap: 8,
              marginBottom: isAIGate ? 12 : 0,
            }}
          >
            <Zap size={14} color="#fff" />
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                fontWeight: "900",
                color: "#fff",
                letterSpacing: 2,
              }}
            >
              VIEW PLANS & UPGRADE
            </Text>
            <ArrowRight size={14} color="#fff" />
          </Pressable>

          {/* Credit pack alternative (only for AI gate) */}
          {isAIGate && (
            <View style={{ gap: 8 }}>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: colors.textSecondary,
                  textAlign: "center",
                  letterSpacing: 2,
                }}
              >
                OR BUY A CREDIT PACK
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {CREDIT_PACKS.map((pack) => (
                  <Pressable
                    key={pack.key}
                    onPress={handleUpgrade}
                    style={{
                      flex: 1,
                      borderWidth: 1,
                      borderColor: colors.textPrimary,
                      padding: 10,
                      alignItems: "center",
                    }}
                  >
                    <Sparkles
                      size={12}
                      color={colors.textSecondary}
                      style={{ marginBottom: 4 }}
                    />
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        fontWeight: "900",
                        color: colors.textPrimary,
                      }}
                    >
                      {pack.plans}
                    </Text>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 8,
                        color: colors.textSecondary,
                      }}
                    >
                      plans
                    </Text>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 9,
                        fontWeight: "700",
                        color: colors.textPrimary,
                        marginTop: 4,
                      }}
                    >
                      ${pack.price_usd.toFixed(2)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
