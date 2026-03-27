import { Platform, Text, View } from "react-native";
import { useEffect } from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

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
          borderWidth: 1,
          borderColor: colors.textPrimary,
          backgroundColor: colors.surface,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          paddingVertical: 14,
        }}
      >
        <Animated.View
          style={[
            {
              width: 14,
              height: 14,
              borderWidth: 2,
              borderColor: colors.textPrimary,
              backgroundColor: colors.accent,
            },
            glyphStyle,
          ]}
        />
        <Text
          style={{
            fontFamily: mono,
            fontSize: 10,
            fontWeight: "900",
            color: colors.textPrimary,
            letterSpacing: 2,
            textTransform: "uppercase",
          }}
        >
          Syncing city pulse
        </Text>
      </View>
    </Animated.View>
  );
}
