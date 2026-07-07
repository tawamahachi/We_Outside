/**
 * Out-of-credits modal — replaces the old PaywallModal. The app is free with a
 * daily (and weekly) AI-credit allowance; when it's spent, this explains when
 * the next credits arrive.
 */

import { View, Text, Pressable, Modal, Platform } from "react-native";
import { X, Hourglass, Zap } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { useCredits } from "@/context/CreditsContext";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

interface CreditsModalProps {
  visible: boolean;
  onDismiss: () => void;
}

function hoursUntil(iso: string | null): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return null;
  return Math.max(1, Math.ceil(ms / 3_600_000));
}

export function CreditsModal({ visible, onDismiss }: CreditsModalProps) {
  const { colors } = useTheme();
  const { credits, weeklyLimitHit } = useCredits();

  const resetHours = hoursUntil(credits.resetsAt);
  const title = weeklyLimitHit ? "WEEKLY LIMIT REACHED" : "OUT OF CREDITS FOR TODAY";
  const desc = weeklyLimitHit
    ? `You've used all ${credits.weeklyLimit} of this week's free AI credits. A fresh week starts Monday.`
    : `You've used all ${credits.dailyLimit} of today's free AI credits. Your allowance refills at midnight${
        resetHours ? ` — about ${resetHours}h from now` : ""
      }.`;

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

          {/* Icon */}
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
            <Hourglass size={22} color={colors.background} />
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
            {title}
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

          {/* Allowance glance */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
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
                {credits.dailyLimit} FREE CREDITS EVERY DAY
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: colors.textSecondary,
                  marginTop: 2,
                }}
              >
                This week: {credits.usedWeek}/{credits.weeklyLimit} used • 1
                credit = 1 instant plan or 1 concierge chat
              </Text>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
