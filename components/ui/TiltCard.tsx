import { useState } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle, type GestureResponderEvent } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { enterSpring } from "@/lib/design";

interface TiltCardProps {
  children: React.ReactNode;
  /** Max tilt in degrees at the card edges. */
  maxTilt?: number;
  /** Lift (scale) applied while the finger is down. */
  liftTo?: number;
  /**
   * When true the card only claims the gesture on drag, letting plain taps fall
   * through to a pressable child. Tilts on drag, navigates on tap.
   */
  passThroughTap?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pseudo-3D card that rotates in X/Y to follow the touch point, giving a
 * tangible parallax/holographic feel. Pure touch events — no gesture-handler.
 */
export function TiltCard({
  children,
  maxTilt = 12,
  liftTo = 1.03,
  passThroughTap = false,
  style,
}: TiltCardProps) {
  const [size, setSize] = useState({ w: 1, h: 1 });
  const rx = useSharedValue(0); // rotateX
  const ry = useSharedValue(0); // rotateY
  const lift = useSharedValue(1);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
  };

  const apply = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    const px = Math.max(0, Math.min(1, locationX / size.w));
    const py = Math.max(0, Math.min(1, locationY / size.h));
    // Centre origin: -1..1
    ry.value = withSpring((px - 0.5) * 2 * maxTilt, enterSpring);
    rx.value = withSpring(-(py - 0.5) * 2 * maxTilt, enterSpring);
  };

  const reset = () => {
    rx.value = withSpring(0, enterSpring);
    ry.value = withSpring(0, enterSpring);
    lift.value = withSpring(1, enterSpring);
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 800 },
      { rotateX: `${rx.value}deg` },
      { rotateY: `${ry.value}deg` },
      { scale: lift.value },
    ],
  }));

  return (
    <Animated.View
      onLayout={onLayout}
      onStartShouldSetResponder={() => !passThroughTap}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => {
        lift.value = withSpring(liftTo, enterSpring);
        apply(e);
      }}
      onResponderMove={apply}
      onResponderRelease={reset}
      onResponderTerminate={reset}
      style={[animatedStyle, style]}
    >
      {children}
    </Animated.View>
  );
}
