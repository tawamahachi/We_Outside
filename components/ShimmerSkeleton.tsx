import {
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useEffect } from "react";
import { useTheme } from "@/context/ThemeContext";

interface ShimmerSkeletonProps {
  width?: DimensionValue;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

export function ShimmerSkeleton({
  width = "100%",
  height,
  radius = 12,
  style,
}: ShimmerSkeletonProps) {
  const { colors, isDark } = useTheme();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(withTiming(1, { duration: 1150 }), -1, false);
  }, [progress]);

  const shimmerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0, 0.5, 1],
      [0.2, 0.55, 0.2],
      Extrapolation.CLAMP,
    ),
    transform: [
      {
        translateX: interpolate(
          progress.value,
          [0, 1],
          [-44, 220],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  return (
    <View
      style={[
        {
          width,
          height,
          overflow: "hidden",
          borderRadius: radius,
          backgroundColor: isDark ? "#342f29" : "#dfd6c2",
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          {
            width: "42%",
            height: "100%",
            backgroundColor: colors.background,
            opacity: 0.3,
          },
          shimmerStyle,
        ]}
      />
    </View>
  );
}
