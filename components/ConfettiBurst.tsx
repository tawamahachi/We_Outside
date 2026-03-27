import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

type PieceConfig = {
  angle: number;
  distance: number;
  delay: number;
  size: number;
  color: string;
  spin: number;
};

const PIECES: PieceConfig[] = [
  { angle: -78, distance: 92, delay: 0, size: 8, color: "#d6a278", spin: 190 },
  { angle: -58, distance: 110, delay: 40, size: 10, color: "#8ba390", spin: 260 },
  { angle: -32, distance: 96, delay: 90, size: 7, color: "#f4f1ea", spin: 200 },
  { angle: -12, distance: 122, delay: 60, size: 9, color: "#3d3830", spin: 320 },
  { angle: 8, distance: 116, delay: 30, size: 11, color: "#8ba390", spin: 240 },
  { angle: 28, distance: 104, delay: 100, size: 7, color: "#d6a278", spin: 180 },
  { angle: 48, distance: 112, delay: 70, size: 10, color: "#3d3830", spin: 300 },
  { angle: 72, distance: 90, delay: 20, size: 8, color: "#f4f1ea", spin: 220 },
  { angle: -68, distance: 130, delay: 110, size: 6, color: "#8ba390", spin: 360 },
  { angle: 66, distance: 128, delay: 120, size: 6, color: "#d6a278", spin: 340 },
];

function ConfettiPiece({ runKey, piece }: { runKey: number; piece: PieceConfig }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    progress.value = withDelay(
      piece.delay,
      withTiming(1, {
        duration: 1200,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [piece.delay, progress, runKey]);

  const radians = (piece.angle * Math.PI) / 180;

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.78, 1], [0, 1, 0]),
    transform: [
      { translateX: Math.cos(radians) * piece.distance * progress.value },
      { translateY: Math.sin(radians) * piece.distance * progress.value - progress.value * 28 },
      { rotate: `${piece.spin * progress.value}deg` },
      { scale: interpolate(progress.value, [0, 0.2, 1], [0.2, 1, 0.7]) },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: "50%",
          top: "16%",
          width: piece.size,
          height: piece.size * 1.8,
          marginLeft: -(piece.size / 2),
          borderRadius: 2,
          backgroundColor: piece.color,
        },
        animatedStyle,
      ]}
    />
  );
}

export function ConfettiBurst({ runKey }: { runKey: number }) {
  if (!runKey) return null;

  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        zIndex: 30,
      }}
    >
      {PIECES.map((piece, index) => (
        <ConfettiPiece key={`${runKey}-${index}`} runKey={runKey} piece={piece} />
      ))}
    </View>
  );
}
