import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import { DEPTH, pressSpring, RADIUS } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface OffsetShadowCardProps {
  children: React.ReactNode;
  onPress?: () => void;
  /** Size of the solid offset block shadow. */
  depth?: number;
  /** Surface fill. Defaults to theme background. */
  fill?: string;
  /** Block shadow colour. Defaults to theme hardShadow. */
  shadowColor?: string;
  borderColor?: string;
  borderWidth?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  disabled?: boolean;
  haptic?: boolean;
}

/**
 * The signature elevated-brutalist surface: a bordered panel sitting above a
 * solid offset "block" shadow. When pressable, the panel springs down toward
 * the shadow on touch for a tactile, physical feel.
 */
export function OffsetShadowCard({
  children,
  onPress,
  depth = DEPTH.md,
  fill,
  shadowColor,
  borderColor,
  borderWidth = 1.5,
  radius = RADIUS.card,
  style,
  contentStyle,
  disabled,
  haptic = true,
}: OffsetShadowCardProps) {
  const { colors } = useTheme();
  const press = useSharedValue(0);

  const surfaceStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: press.value * depth },
      { translateY: press.value * depth },
    ],
  }));

  const resolvedFill = fill ?? colors.background;
  const resolvedShadow = shadowColor ?? colors.hardShadow;
  const resolvedBorder = borderColor ?? colors.textPrimary;

  const surface = (
    <Animated.View
      style={[
        {
          borderWidth,
          borderColor: resolvedBorder,
          backgroundColor: resolvedFill,
          borderRadius: radius,
        },
        contentStyle,
        onPress ? surfaceStyle : undefined,
      ]}
    >
      {children}
    </Animated.View>
  );

  return (
    <View style={[{ position: "relative" }, style]}>
      {/* Solid offset block shadow */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: depth,
          top: depth,
          right: -depth,
          bottom: -depth,
          backgroundColor: resolvedShadow,
          borderRadius: radius,
        }}
      />
      {onPress ? (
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
        >
          {surface}
        </AnimatedPressable>
      ) : (
        surface
      )}
    </View>
  );
}
