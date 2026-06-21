import { View, Text, type TextStyle, type StyleProp } from "react-native";
import { mono } from "@/lib/design";

interface ExtrudedTextProps {
  children: string;
  fontSize?: number;
  color: string;
  /** Colour of the extruded "side" layers. */
  shadowColor: string;
  /** Number of stacked layers — more = thicker extrusion. */
  depth?: number;
  /** Per-layer offset in px. */
  step?: number;
  letterSpacing?: number;
  style?: StyleProp<TextStyle>;
}

/**
 * Real pseudo-3D extruded wordmark: the text is stacked N times, each copy
 * nudged diagonally in the shadow colour, with the face drawn on top. Crisp at
 * any size and fully on-brand — used for the "WE OUTSIDE" mark.
 */
export function ExtrudedText({
  children,
  fontSize = 46,
  color,
  shadowColor,
  depth = 5,
  step = 2,
  letterSpacing = -2,
  style,
}: ExtrudedTextProps) {
  const base: TextStyle = {
    fontFamily: mono,
    fontSize,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing,
  };

  return (
    <View style={{ position: "relative", alignSelf: "flex-start" }}>
      {Array.from({ length: depth }).map((_, i) => {
        const o = (depth - i) * step;
        return (
          <Text
            key={i}
            numberOfLines={1}
            style={[base, { position: "absolute", left: o, top: o, color: shadowColor }]}
          >
            {children}
          </Text>
        );
      })}
      <Text numberOfLines={1} style={[base, { color }, style]}>
        {children}
      </Text>
    </View>
  );
}
