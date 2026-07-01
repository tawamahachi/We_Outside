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
  ArrowRight,
} from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import {
  TIERS,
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
    "You've used all 3 of your free AI credits. Upgrade for unlimited instant date plans.",
  concierge_chat:
    "The AI concierge fine-tunes your plans in chat — a Monthly perk. Upgrade for unlimited concierge.",
  write_reviews:
    "Writing reviews is a paid feature. Share your thoughts on every spot.",
  xp_badges:
    "XP earning and badges require a paid plan. Level up your profile.",
  unlimited_favourites:
    "Free accounts can save up to 5 spots. Upgrade for unlimited saves.",
  share_plans:
    "Sharing plans with friends requires a paid plan. Plan together.",
  live_pulse_full:
    "Full Live Pulse data shows real-time busyness across all venues.",
  restaurant_menu:
    "Full menus are a Weekly Pass perk. Upgrade to browse every dish before you go.",
  offline_plan_fallback:
    "Offline plan mode keeps your night going when data runs out.",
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

  const requiredTierKey = feature
    ? getMinimumTierForFeature(feature)
    : "vibe_pass";
  const requiredTier = TIERS[requiredTierKey];
  const priceLabel =
    requiredTier.pricing.monthly_usd > 0
      ? `$${requiredTier.pricing.monthly_usd.toFixed(2)}/mo`
      : requiredTier.pricing.weekly_usd > 0
        ? `$${requiredTier.pricing.weekly_usd.toFixed(2)}/wk`
        : "Free";

  const desc = feature
    ? FEATURE_DESCRIPTIONS[feature] ??
      `This feature requires ${requiredTier.name}.`
    : "Upgrade to unlock this feature.";

  const handleUpgrade = () => {
    onDismiss();
    router.push("/settings/upgrade" as never);
  };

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
                {requiredTier.name} — {priceLabel}
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: colors.textSecondary,
                  marginTop: 2,
                }}
              >
                Pay via EcoCash • cancel anytime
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
        </Pressable>
      </Pressable>
    </Modal>
  );
}
