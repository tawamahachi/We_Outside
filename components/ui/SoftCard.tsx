import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import { pressSpring, RADIUS, SOFT_SHADOW } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface SoftCardProps {
  children: React.ReactNode;
  onPress?: () => void;
  /** Surface fill. Defaults to theme surface (near-white on cream). */
  fill?: string;
  radius?: number;
  /** Hairline border. Omit for a pure floating surface. */
  borderColor?: string;
  borderWidth?: number;
  /** Drop the soft shadow (e.g. for nested surfaces). */
  flat?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  disabled?: boolean;
  haptic?: boolean;
}

/**
 * The signature "Golden Hour" surface: a rounded panel floating on a warm,
 * diffuse soft shadow. Pressable cards spring gently inward on touch — calm and
 * premium rather than the hard, tactile block-shift of {@link OffsetShadowCard}.
 */
export function SoftCard({
  children,
  onPress,
  fill,
  radius = RADIUS.xl,
  borderColor,
  borderWidth = 0,
  flat = false,
  style,
  contentStyle,
  disabled,
  haptic = true,
}: SoftCardProps) {
  const { colors } = useTheme();
  const press = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - press.value * 0.02 }],
  }));

  const base: ViewStyle = {
    backgroundColor: fill ?? colors.surface,
    borderRadius: radius,
    borderWidth,
    borderColor: borderColor ?? "transparent",
    ...(flat ? {} : SOFT_SHADOW),
  };

  if (!onPress) {
    return <View style={[base, contentStyle, style]}>{children}</View>;
  }

  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={() => {
        press.value = withSpring(1, pressSpring);
      }}
      onPressOut={() => {
        press.value = withSpring(0, pressSpring);
      }}
      onPress={() => {
        if (haptic) tapHaptic().catch(() => {});
        onPress();
      }}
      style={[base, contentStyle, style, animStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
