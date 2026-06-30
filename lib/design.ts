import { Platform } from "react-native";
import { Easing, type WithSpringConfig, type WithTimingConfig } from "react-native-reanimated";

/**
 * Elevated-brutalist design tokens.
 *
 * The app's identity is a terminal / monospace "WE OUTSIDE" system. This module
 * keeps that DNA (mono type, hard borders, uppercase) but layers on the depth
 * and motion language used across the revamped UI: solid offset shadows, spring
 * press feedback, parallax + pseudo-3D tilt, and animated section labels.
 */

export const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

/**
 * "Golden Hour" editorial type. A characterful serif for display + a clean
 * humanist sans for body. Uses platform faces (zero-dependency); can be swapped
 * for Fraunces + Inter later by loading them via @expo-google-fonts.
 */
export const serif = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: 'Georgia, "Times New Roman", serif',
});

export const sans = Platform.select({
  ios: "System",
  android: "sans-serif",
  default: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
});

/** Spring used for press / scale micro-interactions. Snappy but not jittery. */
export const pressSpring: WithSpringConfig = {
  damping: 18,
  stiffness: 320,
  mass: 0.7,
};

/** Softer spring for entrance + layout motion. */
export const enterSpring: WithSpringConfig = {
  damping: 16,
  stiffness: 140,
  mass: 0.9,
};

export const smoothTiming: WithTimingConfig = {
  duration: 480,
  easing: Easing.bezier(0.22, 1, 0.36, 1),
};

/** Signature hard offset-shadow depth (neo-brutalist "block" shadow). */
export const DEPTH = {
  sm: 4,
  md: 6,
  lg: 9,
} as const;

/** Standard tracking for uppercase mono labels. */
export const TRACK = {
  tight: -1,
  label: 2,
  wide: 4,
} as const;

export const RADIUS = {
  none: 0,
  card: 4,
  // Golden Hour soft, rounded corners
  soft: 16,
  xl: 22,
  xxl: 28,
  pill: 999,
} as const;

/**
 * Golden Hour soft shadow — a warm, diffuse drop shadow used by SoftCard and
 * editorial surfaces (the antithesis of the hard offset "block" shadow).
 */
export const SOFT_SHADOW = {
  shadowColor: "#6b4a24",
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.16,
  shadowRadius: 18,
  elevation: 6,
} as const;

/** Lighter soft shadow for chips / small surfaces. */
export const SOFT_SHADOW_SM = {
  shadowColor: "#6b4a24",
  shadowOffset: { width: 0, height: 5 },
  shadowOpacity: 0.12,
  shadowRadius: 10,
  elevation: 3,
} as const;

/** Minimum viewport width (px) at which the desktop layout activates. */
export const DESKTOP_BREAKPOINT = 768;
/** Maximum width of the centred content column on desktop/web. */
export const DESKTOP_MAX_WIDTH = 860;
