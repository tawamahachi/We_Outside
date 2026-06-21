import { useEffect } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Image, type ImageSource } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { VideoView, useVideoPlayer, type VideoSource } from "expo-video";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
  type SharedValue,
} from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import { ScanlineOverlay } from "./ScanlineOverlay";

interface ParallaxHeroProps {
  height: number;
  /** Shared scroll offset from the parent ScrollView for parallax. */
  scrollY?: SharedValue<number>;
  video?: VideoSource;
  image?: ImageSource | number;
  children?: React.ReactNode;
  /** Strength of the bottom fade-to-background scrim (0..1). */
  scrim?: number;
  /** Vertical placement of the overlay children. */
  contentAlign?: "bottom" | "center";
  style?: StyleProp<ViewStyle>;
}

function HeroVideo({ source }: { source: VideoSource }) {
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return (
    <VideoView
      player={player}
      style={{ width: "100%", height: "100%" }}
      contentFit="cover"
      nativeControls={false}
      pointerEvents="none"
    />
  );
}

/**
 * Full-bleed hero: looping muted video (or static image), a slow Ken-Burns
 * drift, scroll parallax, scanline texture, and a gradient scrim that melts
 * into the page background. Overlay content (title, emblem) is passed as
 * children and pinned to the bottom.
 */
export function ParallaxHero({
  height,
  scrollY,
  video,
  image,
  children,
  scrim = 1,
  contentAlign = "bottom",
  style,
}: ParallaxHeroProps) {
  const { colors } = useTheme();
  const drift = useSharedValue(0);

  useEffect(() => {
    drift.value = withRepeat(
      withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  }, []);

  const mediaStyle = useAnimatedStyle(() => {
    const y = scrollY?.value ?? 0;
    return {
      transform: [
        { translateY: y * 0.35 },
        { scale: 1.06 + drift.value * 0.05 },
        { translateX: (drift.value - 0.5) * 14 },
      ],
    };
  });

  return (
    <View style={[{ height, overflow: "hidden", backgroundColor: colors.surface }, style]}>
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }, mediaStyle]}>
        {video ? (
          <HeroVideo source={video} />
        ) : image ? (
          <Image
            source={image as ImageSource}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
            transition={400}
          />
        ) : (
          <LinearGradient
            colors={colors.gradientHero as [string, string, ...string[]]}
            style={{ width: "100%", height: "100%" }}
          />
        )}
      </Animated.View>

      <ScanlineOverlay opacity={0.07} />

      {/* Bottom scrim → background for a seamless blend into the page */}
      <LinearGradient
        pointerEvents="none"
        colors={["transparent", "transparent", colors.background] as [string, string, ...string[]]}
        locations={[0, 0.55, 1]}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: height, opacity: scrim }}
      />

      <View
        pointerEvents="box-none"
        style={{ flex: 1, justifyContent: contentAlign === "center" ? "center" : "flex-end" }}
      >
        {children}
      </View>
    </View>
  );
}
