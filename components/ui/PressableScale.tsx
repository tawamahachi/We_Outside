import { Pressable, type PressableProps, type ViewStyle, type StyleProp } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { pressSpring } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface PressableScaleProps extends Omit<PressableProps, "style"> {
  /** Scale applied while pressed. */
  scaleTo?: number;
  /** Fire a tap haptic on press. Defaults to true. */
  haptic?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/**
 * Generic press target with a spring scale-down and haptic.
 * Use for chips, icon buttons, and anything that does not need a block shadow.
 */
export function PressableScale({
  scaleTo = 0.95,
  haptic = true,
  style,
  children,
  onPress,
  ...rest
}: PressableScaleProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        scale.value = withSpring(scaleTo, pressSpring);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, pressSpring);
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) tapHaptic().catch(() => {});
        onPress?.(e);
      }}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
