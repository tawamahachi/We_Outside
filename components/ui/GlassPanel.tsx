import { Platform, View, type StyleProp, type ViewStyle } from "react-native";
import { BlurView } from "expo-blur";
import { useTheme } from "@/context/ThemeContext";
import { RADIUS } from "@/lib/design";

interface GlassPanelProps {
  children: React.ReactNode;
  intensity?: number;
  radius?: number;
  bordered?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Frosted glass plate for floating over hero media. Uses a real blur on native;
 * web falls back to a translucent fill (blur support is uneven there).
 */
export function GlassPanel({
  children,
  intensity = 28,
  radius = RADIUS.card,
  bordered = true,
  style,
  contentStyle,
}: GlassPanelProps) {
  const { colors, isDark } = useTheme();

  const frame: ViewStyle = {
    borderRadius: radius,
    overflow: "hidden",
    borderWidth: bordered ? 1 : 0,
    borderColor: colors.glassBorder,
  };

  if (Platform.OS === "web") {
    return (
      <View style={[frame, { backgroundColor: colors.glass }, style]}>
        <View style={contentStyle}>{children}</View>
      </View>
    );
  }

  return (
    <View style={[frame, style]}>
      <BlurView
        intensity={intensity}
        tint={isDark ? "dark" : "light"}
        style={[{ backgroundColor: colors.glass }, contentStyle]}
      >
        {children}
      </BlurView>
    </View>
  );
}
