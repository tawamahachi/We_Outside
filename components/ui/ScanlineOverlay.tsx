import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, Pattern, Rect, Line } from "react-native-svg";

interface ScanlineOverlayProps {
  /** Spacing between scanlines in px. */
  gap?: number;
  opacity?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Subtle CRT-style horizontal scanline texture. Sits on top of hero media /
 * surfaces to reinforce the terminal aesthetic without hurting readability.
 * Non-interactive — always pass pointerEvents="none" via the wrapper.
 */
export function ScanlineOverlay({
  gap = 3,
  opacity = 0.06,
  color = "#000000",
  style,
}: ScanlineOverlayProps) {
  return (
    <Svg
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { opacity }, style]}
      width="100%"
      height="100%"
    >
      <Defs>
        <Pattern id="scan" width={1} height={gap} patternUnits="userSpaceOnUse">
          <Line x1={0} y1={0} x2={1} y2={0} stroke={color} strokeWidth={1} />
        </Pattern>
      </Defs>
      <Rect x={0} y={0} width="100%" height="100%" fill="url(#scan)" />
    </Svg>
  );
}
