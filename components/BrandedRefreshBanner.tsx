import { Text, View } from "react-native";
import { useEffect } from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import { sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";

export function BrandedRefreshBanner({ active }: { active: boolean }) {
  const { colors } = useTheme();
  const rotation = useSharedValue(0);
  const height = useSharedValue(active ? 58 : 0);
  const opacity = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    height.value = withTiming(active ? 58 : 0, { duration: 220 });
    opacity.value = withTiming(active ? 1 : 0, { duration: 220 });

    if (active) {
      rotation.value = withRepeat(withTiming(360, { duration: 1000 }), -1, false);
      return;
    }

    rotation.value = 0;
  }, [active, height, opacity, rotation]);

  const containerStyle = useAnimatedStyle(() => ({
    height: height.value,
    opacity: opacity.value,
  }));

  const glyphStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Animated.View
      style={[
        {
          overflow: "hidden",
          marginHorizontal: 16,
          marginTop: 14,
        },
        containerStyle,
      ]}
    >
      <View
        style={{
          borderRadius: RADIUS.xl,
          backgroundColor: colors.surface,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          paddingVertical: 14,
          ...SOFT_SHADOW_SM,
        }}
      >
        <Animated.View
          style={[
            {
              width: 14,
              height: 14,
              borderRadius: 7,
              borderWidth: 2,
              borderColor: colors.border,
              borderTopColor: colors.accent,
            },
            glyphStyle,
          ]}
        />
        <Text
          style={{
            fontFamily: sans,
            fontSize: 12,
            fontWeight: "600",
            color: colors.textPrimary,
          }}
        >
          Syncing city pulse
        </Text>
      </View>
    </Animated.View>
  );
}
