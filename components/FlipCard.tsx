import { useState, type ReactNode } from "react";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { tapHaptic } from "@/lib/haptics";

interface FlipCardProps {
  front: ReactNode;
  back: ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  duration?: number;
}

export function FlipCard({
  front,
  back,
  style,
  disabled = false,
  duration = 360,
}: FlipCardProps) {
  const [showBack, setShowBack] = useState(false);
  const rotation = useSharedValue(0);

  function finishFlip(nextBack: boolean) {
    setShowBack(nextBack);
    rotation.value = withTiming(nextBack ? 180 : 0, { duration: duration / 2 });
  }

  function handlePress() {
    if (disabled) return;
    const nextBack = !showBack;
    tapHaptic().catch(() => {});
    rotation.value = withTiming(90, { duration: duration / 2 }, (finished) => {
      if (finished) {
        runOnJS(finishFlip)(nextBack);
      }
    });
  }

  const shellStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${rotation.value}deg` }],
  }));

  return (
    <Pressable onPress={handlePress} disabled={disabled}>
      <Animated.View style={[style, shellStyle]}>
        <Animated.View
          style={{ transform: [{ rotateY: showBack ? "180deg" : "0deg" }] }}
        >
          {showBack ? back : front}
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}
