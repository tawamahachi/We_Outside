import { useEffect, useState } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
  cancelAnimation,
} from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import { mono, TRACK } from "@/lib/design";

interface MarqueeProps {
  text: string;
  /** Pixels per second. */
  speed?: number;
  fontSize?: number;
  color?: string;
}

/**
 * Continuously scrolling ticker — used for the terminal sub-header strip.
 * The text is duplicated so the loop reads as seamless.
 */
export function Marquee({ text, speed = 36, fontSize = 10, color }: MarqueeProps) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);

  useEffect(() => {
    if (w === 0) return;
    cancelAnimation(x);
    x.value = 0;
    x.value = withRepeat(
      withTiming(-w, { duration: (w / speed) * 1000, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(x);
  }, [w, speed]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  const Segment = ({ measure }: { measure?: boolean }) => (
    <Text
      onLayout={measure ? onLayout : undefined}
      numberOfLines={1}
      style={{
        fontFamily: mono,
        fontSize,
        color: color ?? colors.textSecondary,
        letterSpacing: TRACK.wide,
        textTransform: "uppercase",
        paddingRight: 32,
      }}
    >
      {text}
    </Text>
  );

  return (
    <View style={{ overflow: "hidden" }}>
      <Animated.View style={[{ flexDirection: "row" }, style]}>
        <Segment measure />
        <Segment />
        <Segment />
      </Animated.View>
    </View>
  );
}
