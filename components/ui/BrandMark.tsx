import { Image } from "expo-image";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { brandMedia } from "@/lib/brand-assets";
import { RADIUS } from "@/lib/design";

interface BrandMarkProps {
  /** Edge length in px. Defaults to 48. */
  size?: number;
  /** Corner radius. Defaults to a proportional "soft" rounding. */
  radius?: number;
  /**
   * `default` = cream "wo" mark on the brand green (matches the app icon).
   * `portal`  = green "wo" mark on cream (matches the operator portal icon).
   */
  variant?: "default" | "portal";
  style?: StyleProp<ViewStyle>;
}

/**
 * The real "wo" pin/heart+sparkle mark, badged into a rounded square. This is
 * the same source image used to generate the native app icon and PWA icon
 * sets — use this instead of approximating the mark with a colored box +
 * text so the pin/sparkle shape is actually visible somewhere in-product.
 */
export function BrandMark({ size = 48, radius, variant = "default", style }: BrandMarkProps) {
  const source = variant === "portal" ? brandMedia.appIconPortal : brandMedia.appIcon;
  const r = radius ?? Math.round(size * (RADIUS.soft / 56));

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: r,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Image source={source} style={{ width: size, height: size }} contentFit="cover" />
    </View>
  );
}
