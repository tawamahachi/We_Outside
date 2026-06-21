import { useEffect } from "react";
import { Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  FadeInDown,
} from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import { mono, TRACK } from "@/lib/design";

interface SectionLabelProps {
  /** e.g. "01" — rendered as the bracketed index. */
  index?: string;
  title: string;
  subtitle?: string;
  /** Stagger entrance by this many ms. */
  delay?: number;
}

/**
 * Animated terminal-style section header: "[01] TITLE" with a draw-in accent
 * rule and a blinking cursor block. Replaces the plain "[01] ..." headers.
 */
export function SectionLabel({ index, title, subtitle, delay = 0 }: SectionLabelProps) {
  const { colors } = useTheme();
  const ruleW = useSharedValue(0);
  const blink = useSharedValue(1);

  useEffect(() => {
    ruleW.value = withDelay(delay, withTiming(1, { duration: 620 }));
    blink.value = withRepeat(
      withSequence(withTiming(0.15, { duration: 520 }), withTiming(1, { duration: 520 })),
      -1,
      true,
    );
  }, [delay]);

  const ruleStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: ruleW.value }] }));
  const cursorStyle = useAnimatedStyle(() => ({ opacity: blink.value }));

  return (
    <Animated.View entering={FadeInDown.delay(delay).springify()} style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        {index ? (
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              fontWeight: "900",
              color: colors.accent,
              letterSpacing: TRACK.label,
            }}
          >
            [{index}]
          </Text>
        ) : null}
        <Text
          style={{
            fontFamily: mono,
            fontSize: 22,
            fontWeight: "900",
            color: colors.textPrimary,
            textTransform: "uppercase",
            letterSpacing: TRACK.tight,
          }}
        >
          {title}
        </Text>
        <Animated.View
          style={[
            { width: 11, height: 18, backgroundColor: colors.accent, marginLeft: 2 },
            cursorStyle,
          ]}
        />
      </View>
      {subtitle ? (
        <Text
          style={{
            fontFamily: mono,
            fontSize: 10,
            color: colors.textSecondary,
            letterSpacing: TRACK.label,
            textTransform: "uppercase",
            marginTop: 6,
          }}
        >
          {subtitle}
        </Text>
      ) : null}
      <Animated.View
        style={[
          {
            height: 2,
            backgroundColor: colors.textPrimary,
            marginTop: 10,
            transformOrigin: "left",
          },
          ruleStyle,
        ]}
      />
    </Animated.View>
  );
}
